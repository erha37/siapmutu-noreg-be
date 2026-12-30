const { QueryTypes } = require("sequelize");
const { sequelize, MTrader } = require("./models");
const { HttpError, wrap } = require("./util");

// Identitas pengguna, dikirim frontend dari data login SiapMutu pada setiap
// permintaan. BELUM diverifikasi: header dapat dipalsukan oleh orang yang memanggil
// API ini langsung. Sebelum dipakai di luar jaringan pengembangan, peran dan
// kodeTrader harus diambil dari token yang sudah divalidasi.
const ROLE_PELAKU = [4, 5]; // Admin/Operator Perusahaan
const ROLE_PETUGAS = [1, 2, 3, 6, 7, 11, 12];

const angka = (v) => (/^\d{1,10}$/.test(v || "") && Number(v) > 0 && Number(v) <= 2147483647 ? Number(v) : null);

// NPWP di m_trader tertulis dengan titik/strip, jadi yang dibandingkan hanya angkanya.
async function traderDariNpwp(npwp) {
  const digit = String(npwp || "").replace(/\D/g, "");
  // Angka kembar (mis. 000...) adalah NPWP semu yang dipakai banyak perusahaan.
  if (!/^\d{15,16}$/.test(digit) || /^(\d)\1+$/.test(digit)) return [];
  // NPWP 16 digit badan usaha = "0" + NPWP 15 digit.
  const cari = digit.length === 16 && digit[0] === "0" ? [digit, digit.slice(1)] : [digit];
  const rows = await sequelize.query("SELECT KODE_TRADER FROM m_trader WHERE REGEXP_REPLACE(NPWP, '[^0-9]', '') IN (:cari) ORDER BY KODE_TRADER DESC", {
    replacements: { cari },
    type: QueryTypes.SELECT,
  });
  return rows.map((r) => r.KODE_TRADER);
}

// Mengisi req.pengguna = { id, nama, role, pelaku, traders }.
// traders: daftar KODE_TRADER yang boleh dilihat pelaku usaha; null = petugas (semua).
function kenaliPengguna(req, res, next) {
  return wrap(async () => {
    const role = angka(req.get("X-User-Role"));
    if (!role) throw new HttpError(401, "Data login tidak lengkap. Silakan logout lalu login kembali.");
    const pelaku = ROLE_PELAKU.includes(role);
    if (!pelaku && !ROLE_PETUGAS.includes(role)) throw new HttpError(403, "Peran akun Anda tidak memiliki akses ke layanan ini.");
    let nama = "";
    try {
      nama = decodeURIComponent(req.get("X-User-Name") || "").slice(0, 80);
    } catch {
      // header rusak: biarkan kosong
    }
    let traders = null;
    if (pelaku) {
      const kode = angka(req.get("X-User-Trader"));
      traders = kode ? [kode] : await traderDariNpwp(req.get("X-User-Npwp"));
      if (!traders.length) throw new HttpError(403, "Akun pelaku usaha ini belum terhubung dengan kode trader atau NPWP yang terdaftar.");
    }
    req.pengguna = { id: angka(req.get("X-User-Id")), nama, role, pelaku, traders };
    next();
  })(req, res);
}

function khususPetugas(req, res, next) {
  if (req.pengguna.pelaku) return res.status(403).json({ error: "Menu ini hanya untuk petugas." });
  next();
}

const traderAda = (kode) => MTrader.count({ where: { KODE_TRADER: kode } }).then((n) => n > 0);

module.exports = { kenaliPengguna, khususPetugas, traderAda };
