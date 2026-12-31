const express = require("express");
const { QueryTypes } = require("sequelize");
const { sequelize, MTrader, TNoregTrader } = require("../models");
const { HttpError, wrap } = require("../util");

const router = express.Router();

// NPWP di m_trader tertulis dengan titik/strip, jadi yang dibandingkan hanya angkanya.
async function cariNpwp(npwp) {
  const digit = String(npwp || "").replace(/\D/g, "");
  // Angka kembar (mis. 000...) adalah NPWP semu yang dipakai banyak perusahaan.
  if (!/^\d{15,16}$/.test(digit) || /^(\d)\1+$/.test(digit)) throw new HttpError(400, "NPWP harus 15 atau 16 digit angka yang sah.");
  // NPWP 16 digit badan usaha = "0" + NPWP 15 digit.
  const cari = digit.length === 16 && digit[0] === "0" ? [digit, digit.slice(1)] : [digit];
  const rows = await sequelize.query("SELECT KODE_TRADER, NAMA FROM m_trader WHERE REGEXP_REPLACE(NPWP, '[^0-9]', '') IN (:cari) ORDER BY KODE_TRADER DESC", {
    replacements: { cari },
    type: QueryTypes.SELECT,
  });
  if (!rows.length) throw new HttpError(404, "NPWP tidak ditemukan di data perusahaan.");
  return { digit, rows };
}

const namaUnik = (rows) => [...new Set(rows.map((r) => r.NAMA))];

function khususPelaku(req, res, next) {
  if (!req.pengguna.pelaku) return res.status(403).json({ error: "Pencocokan perusahaan hanya untuk pelaku usaha." });
  next();
}
router.use(khususPelaku);

// GET /api/trader — perusahaan yang sudah dicocokkan dengan akun ini.
router.get(
  "/",
  wrap(async (req, res) => {
    const { traders } = req.pengguna;
    const rows = traders.length ? await MTrader.findAll({ attributes: ["NAMA"], where: { KODE_TRADER: traders } }) : [];
    res.json({ cocok: traders.length > 0, perusahaan: namaUnik(rows) });
  })
);

// POST /api/trader/cari { npwp } — nama perusahaan untuk dikonfirmasi pengguna; belum menyimpan apa pun.
router.post(
  "/cari",
  wrap(async (req, res) => res.json({ perusahaan: namaUnik((await cariNpwp(req.body.npwp)).rows) }))
);

// POST /api/trader { npwp } — menyimpan pencocokan; hanya sekali per kodeTrader login.
router.post(
  "/",
  wrap(async (req, res) => {
    const { kodeLogin } = req.pengguna;
    const { digit, rows } = await cariNpwp(req.body.npwp);
    try {
      await sequelize.transaction(async (transaction) => {
        const ada = await TNoregTrader.findOne({ where: { KODE_TRADER_LOGIN: kodeLogin }, lock: true, transaction });
        if (ada) throw new HttpError(409, "Akun ini sudah dicocokkan. Hubungi petugas bila perusahaannya keliru.");
        await TNoregTrader.bulkCreate(
          rows.map((r) => ({ KODE_TRADER: r.KODE_TRADER, KODE_TRADER_LOGIN: kodeLogin, NPWP: digit, USER_CREATE: String(req.userId).slice(0, 100), DATE_CREATE: new Date() })),
          { transaction }
        );
      });
    } catch (e) {
      if (e.name !== "SequelizeUniqueConstraintError") throw e;
      throw new HttpError(409, "Perusahaan dengan NPWP ini sudah dicocokkan dengan akun lain. Hubungi petugas.");
    }
    res.status(201).json({ cocok: true, perusahaan: namaUnik(rows) });
  })
);

module.exports = router;
