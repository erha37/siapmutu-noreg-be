const express = require("express");
const c = require("../controllers/suratController");

const router = express.Router();

// template dan kandidat harus di atas "/:id" supaya tidak terbaca sebagai id surat.
router.get("/template", c.ambilTemplate);
router.get("/kandidat", c.kandidat);
router.get("/", c.daftar);
router.post("/", c.buat);
router.get("/:id", c.lihat);
router.put("/:id", c.ubah);
router.delete("/:id", c.hapus);
router.get("/:id/pdf", c.cetakPdf);
router.post("/:id/aksi", c.jalankanAksi);
router.post("/:id/noreg", c.inputNoReg);
router.post("/:id/tolak-negara", c.tolakNegara);

module.exports = router;
