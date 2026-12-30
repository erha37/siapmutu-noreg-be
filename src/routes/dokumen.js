const express = require("express");
const fs = require("fs");
const path = require("path");
const { TNoreg, TNoregDoc } = require("../models");
const { HttpError, wrap } = require("../util");

const router = express.Router();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads"));
const POLA_PATH = /^\d{4}\/\d{2}\/[a-z0-9]+\.[a-z]+$/;

// Berkas baru diunggah frontend langsung ke file server: <FILE_URL>/view/<fileId>/<nama berkas>.
const FILE_URL = process.env.FILE_URL;
if (!FILE_URL) throw new Error("FILE_URL (alamat file server) belum diisi di backend/.env.");
const POLA_VIEW = /^\/view\/[0-9a-f-]{36}\/[^/?#\\\s]+\.(pdf|jpe?g|png|xlsx?|docx?)$/i;
const berkasValid = (f) => typeof f === "string" && f.startsWith(FILE_URL) && POLA_VIEW.test(f.slice(FILE_URL.length));

// Pelaku usaha hanya boleh membuka berkas milik permohonannya sendiri.
async function bolehLihat(file, { traders }) {
  if (!traders) return true;
  const dok = await TNoregDoc.findAll({ attributes: ["NOREG_ID"], where: { NOREG_DOC_FILE: file } });
  return dok.length > 0 && (await TNoreg.count({ where: { NOREG_ID: dok.map((d) => d.NOREG_ID), KODE_TRADER: traders } })) > 0;
}

// GET /api/dokumen/YYYY/MM/nama.ext — hanya untuk berkas lama di UPLOAD_DIR.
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

module.exports = { router, berkasValid };
