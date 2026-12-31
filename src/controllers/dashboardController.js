const { QueryTypes } = require("sequelize");
const { sequelize } = require("../models");
const { NR, namaNegara } = require("../workflow/stages");
const { HttpError, wrap, fmtDate } = require("../util");

// Status di luar daftar ini (draft, dikembalikan, dibatalkan, ditolak negara) dihitung sebagai "lainnya".
const KELOMPOK = {
  [NR.TERKIRIM]: "masuk",
  [NR.DITERIMA]: "proses",
  [NR.MENUNGGU_NEGARA]: "proses",
  [NR.TERBIT]: "terbit",
  [NR.LISTING]: "terbit",
  [NR.SUSPEND]: "suspend",
};

// Dua angka pertama kode wilayah BPS, sesuai isi NOREG_UPI_PROP.
const PROVINSI = {
  11: "Aceh",
  12: "Sumatera Utara",
  13: "Sumatera Barat",
  14: "Riau",
  15: "Jambi",
  16: "Sumatera Selatan",
  17: "Bengkulu",
  18: "Lampung",
  19: "Kepulauan Bangka Belitung",
  21: "Kepulauan Riau",
  31: "DKI Jakarta",
  32: "Jawa Barat",
  33: "Jawa Tengah",
  34: "DI Yogyakarta",
  35: "Jawa Timur",
  36: "Banten",
  51: "Bali",
  52: "Nusa Tenggara Barat",
  53: "Nusa Tenggara Timur",
  61: "Kalimantan Barat",
  62: "Kalimantan Tengah",
  63: "Kalimantan Selatan",
  64: "Kalimantan Timur",
  65: "Kalimantan Utara",
  71: "Sulawesi Utara",
  72: "Sulawesi Tengah",
  73: "Sulawesi Selatan",
  74: "Sulawesi Tenggara",
  75: "Gorontalo",
  76: "Sulawesi Barat",
  81: "Maluku",
  82: "Maluku Utara",
  91: "Papua Barat",
  94: "Papua",
};
const TIDAK_DIKETAHUI = "Tidak diketahui";

// Data lama memuat kode rusak seperti "CN)" dan "-97".
function negaraDari(kode) {
  const k = (kode || "").replace(/[^A-Z]/gi, "").toUpperCase();
  return k ? namaNegara(k) : TIDAK_DIKETAHUI;
}
function provinsiDari(kode) {
  const k = /^\d{2}/.exec(kode || "")?.[0];
  return k ? PROVINSI[k] || `Kode ${kode}` : TIDAK_DIKETAHUI;
}

const kosong = () => ({ masuk: 0, proses: 0, terbit: 0, suspend: 0 });

function kluster(rows, namaDari) {
  const peta = new Map();
  for (const r of rows) {
    const nama = namaDari(r);
    if (!peta.has(nama)) peta.set(nama, { nama, ...kosong(), total: 0 });
    const k = peta.get(nama);
    k[KELOMPOK[r.status]] += r.jumlah;
    k.total += r.jumlah;
  }
  return [...peta.values()].sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, "id"));
}

// ---------- GET /api/dashboard?tahun=2026&bulan=12 ----------
// Menurut tanggal pengajuan. Tanpa tahun = tahun berjalan (WIB); tanpa bulan = setahun penuh.
const ringkasan = wrap(async (req, res) => {
  const tahunIni = Number(fmtDate(new Date()).slice(0, 4));
  const { tahun = String(tahunIni), bulan = "" } = req.query;
  if (!/^20\d{2}$/.test(tahun)) throw new HttpError(400, "Tahun tidak valid.");
  if (!/^(|0?[1-9]|1[0-2])$/.test(bulan)) throw new HttpError(400, "Bulan tidak valid.");
  const th = Number(tahun);
  const bl = Number(bulan) || null;
  const awalBulan = (t, b) => `${t}-${String(b).padStart(2, "0")}-01`;
  const { traders } = req.pengguna;
  const milik = traders ? "AND KODE_TRADER IN (:traders)" : "";
  const opsi = {
    type: QueryTypes.SELECT,
    replacements: {
      traders,
      dari: awalBulan(th, bl || 1),
      sampai: bl && bl < 12 ? awalBulan(th, bl + 1) : awalBulan(th + 1, 1),
    },
  };
  const [rows, [{ awal }]] = await Promise.all([
    sequelize.query(
      `SELECT NOREG_STATUS AS status, NOREG_NEG AS negara, NOREG_UPI_PROP AS provinsi, COUNT(*) AS jumlah
       FROM t_noreg WHERE NOREG_TGL >= :dari AND NOREG_TGL < :sampai ${milik} GROUP BY NOREG_STATUS, NOREG_NEG, NOREG_UPI_PROP`,
      opsi
    ),
    sequelize.query(`SELECT YEAR(MIN(NOREG_TGL)) AS awal FROM t_noreg WHERE 1 = 1 ${milik}`, opsi),
  ]);

  const jumlah = kosong();
  let lainnya = 0;
  for (const r of rows) {
    r.jumlah = Number(r.jumlah);
    if (KELOMPOK[r.status]) jumlah[KELOMPOK[r.status]] += r.jumlah;
    else lainnya += r.jumlah;
  }
  const dihitung = rows.filter((r) => KELOMPOK[r.status]);
  const tahunAwal = Math.min(awal || tahunIni, tahunIni);
  res.json({
    tahun: th,
    bulan: bl,
    tahunTersedia: Array.from({ length: tahunIni - tahunAwal + 1 }, (_, i) => tahunIni - i),
    ringkasan: jumlah,
    lainnya,
    negara: kluster(dihitung, (r) => negaraDari(r.negara)),
    provinsi: kluster(dihitung, (r) => provinsiDari(r.provinsi)),
  });
});

module.exports = { ringkasan };
