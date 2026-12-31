const express = require("express");
const c = require("../controllers/permohonanController");

const router = express.Router();

router.param("id", c.cekPemilik);

router.get("/", c.daftar);
router.post("/", c.ajukan);
router.get("/:id", c.lihat);
router.put("/:id", c.ajukanUlang);
router.get("/:id/appendix.pdf", c.cetakAppendix);
router.post("/:id/transisi", c.transisi);

module.exports = router;
