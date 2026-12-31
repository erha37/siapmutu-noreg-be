const express = require("express");
const { QueryTypes } = require("sequelize");
const { sequelize, MTrader, TNoregTrader } = require("../models");
const { HttpError, wrap } = require("../util");

const router = express.Router();

const USER_API_URL = process.env.USER_API_URL;
if (!USER_API_URL) throw new Error("USER_API_URL (layanan user SiapMutu) belum diisi di backend/.env.");

// NPWP 16 digit badan usaha = "0" + NPWP 15 digit.
const npwp15 = (v) => String(v ?? "").replace(/\D/g, "").replace(/^0(\d{15})$/, "$1");

// NPWP perusahaan akun ini menurut SiapMutu, dibaca dengan token pengguna sendiri.
// Bila tidak dapat dipastikan, pencocokan ditolak.
async function npwpSiapMutu(req) {
  let body;
  try {
    const r = await fetch(`${USER_API_URL}/trader/${req.pengguna.kodeLogin}`, {
      headers: { Authorization: req.get("Authorization") },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error(`status ${r.status}`);
    body = await r.json();
  } catch (e) {
    console.error("Layanan trader SiapMutu:", e.message, e.cause?.code || "");
    throw new HttpError(502, "Data perusahaan di SiapMutu tidak dapat diperiksa saat ini. Coba lagi nanti.");
  }
  const data = [body, body?.data, body?.result].find((d) => d?.npwp);
  if (!data) {
    console.error("Layanan trader SiapMutu: npwp tidak ada. Isi respons:", Object.keys(body || {}), Object.keys(body?.data || {}));
    throw new HttpError(502, "NPWP perusahaan Anda tidak tercatat di SiapMutu, sehingga tidak dapat dicocokkan. Hubungi petugas.");
  }
  return data.npwp;
}

// NPWP di m_trader tertulis dengan titik/strip, jadi yang dibandingkan hanya angkanya.
async function cariNpwp(req) {
  const { npwp } = req.body;
  const digit = String(npwp || "").replace(/\D/g, "");
  // Angka kembar (mis. 000...) adalah NPWP semu yang dipakai banyak perusahaan.
  if (!/^\d{15,16}$/.test(digit) || /^(\d)\1+$/.test(digit)) throw new HttpError(400, "NPWP harus 15 atau 16 digit angka yang sah.");
  if (npwp15(digit) !== npwp15(await npwpSiapMutu(req))) throw new HttpError(403, "NPWP tidak sama dengan data perusahaan akun Anda di SiapMutu.");
  const cari = [npwp15(digit), `0${npwp15(digit)}`];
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
  wrap(async (req, res) => res.json({ perusahaan: namaUnik((await cariNpwp(req)).rows) }))
);

// POST /api/trader { npwp } — menyimpan pencocokan; hanya sekali per kodeTrader login.
router.post(
  "/",
  wrap(async (req, res) => {
    const { kodeLogin } = req.pengguna;
    const { digit, rows } = await cariNpwp(req);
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
