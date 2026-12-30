const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { TNoreg, TNoregDoc } = require("../models");
const { HttpError, wrap, fmtDate } = require("../util");

const router = express.Router();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads"));
const MAX_BYTES = 2 * 1024 * 1024; // PPTX: "Dokumen Max. 2 Mb"
const EKSTENSI = ["pdf", "jpg", "jpeg", "png", "xls", "xlsx", "doc", "docx"];
const POLA_PATH = /^\d{4}\/\d{2}\/[a-z0-9]+\.[a-z]+$/;

const bacaBody = (req, res, next) =>
  express.raw({ type: () => true, limit: MAX_BYTES })(req, res, (err) => {
    if (!err) return next();
    res.status(err.status || 400).json({ error: err.status === 413 ? "Ukuran berkas maksimal 2 MB." : "Berkas gagal dibaca." });
  });

// POST /api/dokumen?ext=pdf — isi berkas mentah pada body. Berkas disimpan sebagai
// YYYY/MM/<acak>.<ext>, sama dengan format NOREG_DOC_FILE yang sudah ada.
router.post(
  "/",
  bacaBody,
  wrap(async (req, res) => {
    const ext = String(req.query.ext || "").toLowerCase();
    if (!EKSTENSI.includes(ext)) throw new HttpError(400, `Jenis berkas harus salah satu dari: ${EKSTENSI.join(", ")}.`);
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new HttpError(400, "Berkas kosong.");
    const [y, m] = fmtDate(new Date()).split("-");
    const file = `${y}/${m}/${crypto.randomBytes(16).toString("hex")}.${ext}`;
    const tujuan = path.join(UPLOAD_DIR, file);
    await fs.promises.mkdir(path.dirname(tujuan), { recursive: true });
    await fs.promises.writeFile(tujuan, req.body);
    res.status(201).json({ file });
  })
);

// Pelaku usaha hanya boleh membuka berkas milik permohonannya sendiri.
async function bolehLihat(file, { traders }) {
  if (!traders) return true;
  const dok = await TNoregDoc.findAll({ attributes: ["NOREG_ID"], where: { NOREG_DOC_FILE: file } });
  return dok.length > 0 && (await TNoreg.count({ where: { NOREG_ID: dok.map((d) => d.NOREG_ID), KODE_TRADER: traders } })) > 0;
}

// GET /api/dokumen/YYYY/MM/nama.ext
router.get(
  "/:y/:m/:nama",
  wrap(async (req, res) => {
    const file = `${req.params.y}/${req.params.m}/${req.params.nama}`;
    if (!POLA_PATH.test(file) || !(await bolehLihat(file, req.pengguna)) || !fs.existsSync(path.join(UPLOAD_DIR, file))) {
      throw new HttpError(404, "Berkas tidak ada di server ini (kemungkinan tersimpan di server SiapMutu lama).");
    }
    res.set("X-Content-Type-Options", "nosniff");
    res.sendFile(file, { root: UPLOAD_DIR });
  })
);

module.exports = { router, berkasValid: (f) => POLA_PATH.test(f || "") };
