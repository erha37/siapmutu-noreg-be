// Alur proses (PPTX "Nomor Registrasi Ekspor", slide 2) dipetakan ke 11 tahap.
//
// Tahap TIDAK disimpan sebagai kolom, melainkan diturunkan dari:
//   - t_noreg.NOREG_STATUS (kode asli m_tabel JENIS='044'), dan
//   - status surat / nodin yang memuat permohonan tersebut.
const STAGES = [
  { id: 1, key: "PENGAJUAN", label: "Ajukan Permohonan & Upload Dokumen", aktor: "UPI / Pelaku Usaha" },
  { id: 2, key: "VERIFIKASI", label: "Verifikasi Permohonan", aktor: "Verifikator" },
  { id: 3, key: "KONSEP_SURAT", label: "Konsep Surat Permohonan ke Negara Tujuan", aktor: "Operator / Verifikator" },
  { id: 4, key: "REKOMENDASI", label: "Rekomendasi Ketua Tim Kerja", aktor: "Ketua Tim Kerja" },
  { id: 5, key: "PERSETUJUAN", label: "Persetujuan Kepala Pusat", aktor: "Kepala Pusat" },
  { id: 6, key: "KIRIM_SURAT", label: "Kirim Surat Permohonan ke Negara Tujuan", aktor: "Operator / Verifikator" },
  { id: 7, key: "TERIMA_BALASAN", label: "Menerima Balasan Persetujuan No. Reg", aktor: "Operator / Verifikator" },
  { id: 8, key: "INPUT_NOREG", label: "Input No. Reg ke Aplikasi SiapMutu", aktor: "Operator / Verifikator" },
  { id: 9, key: "NODIN", label: "Kirim Nodin ke Kepala BPPMHKP", aktor: "Operator / Verifikator" },
  { id: 10, key: "SERTIFIKAT", label: "Terbit Sertifikat Pengesahan Nomor Registrasi UPI", aktor: "Kepala BPPMHKP" },
  { id: 11, key: "SELESAI", label: "Selesai", aktor: "-" },
  // Di luar 11 tahap: permohonan dibatalkan (NR09) atau ditolak negara tujuan (NR10).
  { id: 0, key: "DIHENTIKAN", label: "Proses Dihentikan", aktor: "-" },
];

const NR = {
  DRAFT: "NR01",
  TERKIRIM: "NR02",
  TERBIT: "NR03",
  DITERIMA: "NR04",
  DITOLAK: "NR05",
  LISTING: "NR06",
  MENUNGGU_NEGARA: "NR07",
  SUSPEND: "NR08",
  DIBATALKAN: "NR09",
  DITOLAK_NEGARA: "NR10",
};

// Kode status yang ditambahkan aplikasi ini ke m_tabel JENIS='044' (lihat seed/sync.js).
const STATUS_TAMBAHAN = { NR09: "DIBATALKAN", NR10: "DITOLAK NEGARA TUJUAN" };

// t = t_noreg, s = surat permohonan, n = nodin (lihat FROM_SQL).
const STAGE_SQL = `(CASE
  WHEN t.NOREG_STATUS = 'NR02' THEN 2
  WHEN t.NOREG_STATUS = 'NR04' THEN
    CASE s.STATUS WHEN 'DIAJUKAN' THEN 4 WHEN 'DIREKOMENDASI' THEN 5 WHEN 'DISETUJUI' THEN 6 ELSE 3 END
  WHEN t.NOREG_STATUS = 'NR07' THEN
    CASE WHEN n.STATUS = 'DIKIRIM' THEN 10
         WHEN COALESCE(t.NOREG_SERT_NO, '') <> '' THEN 9
         WHEN s.TGL_BALASAN IS NOT NULL THEN 8
         ELSE 7 END
  WHEN t.NOREG_STATUS IN ('NR03', 'NR06', 'NR08') THEN 11
  WHEN t.NOREG_STATUS IN ('NR09', 'NR10') THEN 0
  ELSE 1 END)`;

const FROM_SQL = `FROM t_noreg t
  LEFT JOIN t_noreg_surat_det ds ON ds.JENIS = 'SURAT' AND ds.NOREG_ID = t.NOREG_ID
  LEFT JOIN t_noreg_surat s ON s.SURAT_ID = ds.SURAT_ID
  LEFT JOIN t_noreg_surat_det dn ON dn.JENIS = 'NODIN' AND dn.NOREG_ID = t.NOREG_ID
  LEFT JOIN t_noreg_surat n ON n.SURAT_ID = dn.SURAT_ID`;

const STATUS_LABELS = {
  NR01: "Draft",
  NR02: "Menunggu Verifikasi",
  NR03: "Selesai",
  NR04: "Proses",
  NR05: "Dikembalikan",
  NR06: "Listing",
  NR07: "Proses",
  NR08: "Suspend",
  NR09: "Dibatalkan",
  NR10: "Ditolak Negara",
};

function deriveStatusLabel(kode) {
  return STATUS_LABELS[kode] || kode || "-";
}

const DOK_HACCP = "1009";
// 1009, 1011..1013 = kode asli di m_tabel; kode dokumen khusus negara lainnya
// belum ada di m_tabel sehingga didefinisikan di sini (maks. 4 karakter).
const DOKUMEN_MASTER = {
  1009: "Sertifikat HACCP",
  1011: "Surat Permohonan Nomor Registrasi",
  1012: "Surat Pernyataan Pemanfaatan Nomor Registrasi yang Bermaterai",
  1013: "Data Spesies/Produk (Excel) — khusus Costa Rica",
  SA01: "Self-audit — khusus Arab Saudi",
  SA02: "Surat kesediaan inspeksi — khusus Arab Saudi",
  RU01: "Kuesioner berbahasa Rusia — khusus Rusia",
  CN01: "Registration Conditions and Inspection — khusus China",
  TR01: "Establishment information checklist — khusus Turki",
};
const DOKUMEN_WAJIB = ["1009", "1011", "1012"];

// Persyaratan khusus per KODE negara (kode dari master service listNegara).
// Untuk mewajibkan Appendix pada negara lain, cukup set appendix: true.
const NEGARA_KHUSUS = {
  CR: { appendix: false, dokumen: ["1013"] },
  VN: { appendix: true, dokumen: [] },
  SA: { appendix: false, dokumen: ["SA01", "SA02"] },
  RU: { appendix: false, dokumen: ["RU01"] },
  CN: { appendix: false, dokumen: ["CN01"] },
  TR: { appendix: false, dokumen: ["TR01"] },
};

function butuhAppendix(kodeNegara) {
  return !!NEGARA_KHUSUS[kodeNegara]?.appendix;
}

const NAMA_KHUSUS = {
  id: { EU: "Uni Eropa", EEU: "Uni Ekonomi Eurasia" },
  en: { EU: "European Union", EEU: "Eurasian Economic Union" },
};
function namaNegara(kode, bahasa = "id") {
  if (NAMA_KHUSUS[bahasa][kode]) return NAMA_KHUSUS[bahasa][kode];
  if (!/^[A-Z]{2}$/.test(kode || "")) return kode || "-";
  return new Intl.DisplayNames([bahasa], { type: "region" }).of(kode);
}

const JENIS_PRODUK_OPTIONS = ["Canned", "Dried", "Fresh", "Frozen", "Live"];

module.exports = {
  STAGES,
  NR,
  STAGE_SQL,
  FROM_SQL,
  STATUS_TAMBAHAN,
  STATUS_LABELS,
  deriveStatusLabel,
  DOK_HACCP,
  DOKUMEN_MASTER,
  DOKUMEN_WAJIB,
  NEGARA_KHUSUS,
  butuhAppendix,
  namaNegara,
  JENIS_PRODUK_OPTIONS,
};
