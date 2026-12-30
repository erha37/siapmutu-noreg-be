const express = require("express");
const { STAGES, DOKUMEN_MASTER, DOKUMEN_WAJIB, NEGARA_KHUSUS, DOK_HACCP, JENIS_PRODUK_OPTIONS } = require("../workflow/stages");

const router = express.Router();
const dok = (kode) => ({ kode, label: DOKUMEN_MASTER[kode] });

// GET /api/meta — aturan formulir. Daftar negara TIDAK ada di sini: frontend
// mengambilnya dari master service (listNegara), lalu mencocokkan KODE negara
// dengan negaraKhusus untuk mengetahui dokumen tambahan & kewajiban appendix.
router.get("/", (req, res) => {
  const negaraKhusus = {};
  for (const [kode, v] of Object.entries(NEGARA_KHUSUS)) {
    negaraKhusus[kode] = { appendix: v.appendix, dokumenTambahan: v.dokumen.map(dok) };
  }
  res.json({
    stages: STAGES,
    jenisProdukOptions: JENIS_PRODUK_OPTIONS,
    gradeOptions: ["A", "B", "C"],
    kodeHaccp: DOK_HACCP,
    dokumenWajib: DOKUMEN_WAJIB.map(dok),
    negaraKhusus,
  });
});

module.exports = router;
