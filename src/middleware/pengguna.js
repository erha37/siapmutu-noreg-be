const { TNoregTrader } = require("../models");
const { HttpError, wrap } = require("../util");

const ROLE_PELAKU = [4, 5]; // Admin/Operator Perusahaan
const ROLE_PETUGAS = [1, 2, 3, 6, 7, 11, 12];

const angka = (v) => (/^\d{1,10}$/.test(v ?? "") && Number(v) > 0 && Number(v) <= 2147483647 ? Number(v) : null);

const diperingatkan = new Set();
// Isi token selalu didahulukan karena tanda tangannya sudah diperiksa.
// shortcut: bila token tidak memuatnya, dipakai header yang masih bisa dipalsukan;
// hapus cadangan ini setelah isi token SiapMutu dipastikan.
function klaim(req, nama, header) {
  const nilai = angka(req.user[nama]);
  if (nilai) return nilai;
  if (!diperingatkan.has(nama)) {
    diperingatkan.add(nama);
    console.warn(`⚠ Token login tidak memuat "${nama}" berupa angka; dibaca dari header ${header} yang bisa dipalsukan. Isi token: ${Object.keys(req.user).join(", ")}`);
  }
  return angka(req.get(header));
}

// Mengisi req.pengguna = { id, nama, role, pelaku, kodeLogin, traders }.
// traders: daftar KODE_TRADER (m_trader) yang boleh dilihat pelaku usaha; null = petugas (semua).
function kenaliPengguna(req, res, next) {
  return wrap(async () => {
    const role = klaim(req, "role", "X-User-Role");
    if (!role) throw new HttpError(401, "Data login tidak lengkap. Silakan logout lalu login kembali.");
    const pelaku = ROLE_PELAKU.includes(role);
    if (!pelaku && !ROLE_PETUGAS.includes(role)) throw new HttpError(403, "Peran akun Anda tidak memiliki akses ke layanan ini.");
    let nama = "";
    try {
      nama = decodeURIComponent(req.get("X-User-Name") || "").slice(0, 80);
    } catch {
      // header rusak: biarkan kosong
    }
    let kodeLogin = null;
    let traders = null;
    if (pelaku) {
      kodeLogin = klaim(req, "kodeTrader", "X-User-Trader");
      if (!kodeLogin) throw new HttpError(403, "Akun pelaku usaha ini tidak memiliki kode trader.");
      const cocok = await TNoregTrader.findAll({ where: { KODE_TRADER_LOGIN: kodeLogin }, order: [["KODE_TRADER", "DESC"]] });
      traders = cocok.map((c) => c.KODE_TRADER);
    }
    req.pengguna = { id: klaim(req, "userId", "X-User-Id"), nama, role, pelaku, kodeLogin, traders };
    next();
  })(req, res);
}

function khususPetugas(req, res, next) {
  if (req.pengguna.pelaku) return res.status(403).json({ error: "Menu ini hanya untuk petugas." });
  next();
}

function khususPelaku(req, res, next) {
  if (!req.pengguna.pelaku) return res.status(403).json({ error: "Pencocokan perusahaan hanya untuk pelaku usaha." });
  next();
}

// Pelaku usaha harus mencocokkan akunnya lewat NPWP (POST /api/trader) lebih dahulu.
function wajibCocok(req, res, next) {
  if (req.pengguna.traders?.length === 0) return res.status(403).json({ error: "Akun ini belum dicocokkan dengan data perusahaan. Masukkan NPWP terlebih dahulu." });
  next();
}

module.exports = { kenaliPengguna, khususPetugas, khususPelaku, wajibCocok };
