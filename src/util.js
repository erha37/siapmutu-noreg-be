class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Membungkus handler async: error bisnis (HttpError) dikirim apa adanya, error
// lain dicatat di log server dan dibalas pesan umum.
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ error: "Ada permohonan yang baru saja dimasukkan ke surat/nodin lain. Muat ulang daftar." });
    }
    console.error(err);
    const belumSync = err.original?.code === "ER_NO_SUCH_TABLE";
    res.status(500).json({
      error: belumSync ? "Tabel surat/log belum ada di database. Jalankan: npm run db:sync" : "Terjadi kesalahan pada server.",
    });
  }
};

// Tanggal kalender WIB dalam format YYYY-MM-DD.
function fmtDate(d) {
  if (!d) return null;
  if (typeof d === "string") return d.slice(0, 10);
  return new Date(d).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
}
function fmtDateTime(d) {
  return d ? new Date(d).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).slice(0, 16) : null;
}

const isTanggal = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

// MariaDB lokal berjalan non-strict: teks yang terlalu panjang dipotong diam-diam.
// Karena itu panjang isian diperiksa terhadap definisi kolom model sebelum disimpan.
function cekPanjang(model, data, label = {}) {
  for (const [k, v] of Object.entries(data)) {
    const max = model.rawAttributes[k]?.type?._length;
    if (typeof v === "string" && max && v.length > max) {
      throw new HttpError(400, `${label[k] || k} maksimal ${max} karakter (saat ini ${v.length}).`);
    }
  }
}

const teks = (v) => (v == null ? "" : String(v).trim());

module.exports = { HttpError, wrap, fmtDate, fmtDateTime, isTanggal, cekPanjang, teks };
