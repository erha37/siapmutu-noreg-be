// Persiapan bersama semua berkas uji: database sementara, layanan SiapMutu tiruan,
// token buatan, dan pengirim permintaan. Database ppkonline tidak disentuh.
require("dotenv").config();
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const mysql = require("mysql2/promise");

if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST)) throw new Error("Uji API hanya boleh dijalankan pada MySQL lokal (DB_HOST=localhost).");

const DB = `noreg_uji_${process.pid}`;
const kunci = crypto.randomBytes(64);
const UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "noreg-uji-"));
const FILE_URL = "http://berkas.uji";
Object.assign(process.env, { DB_NAME: DB, JWT_SECRET: kunci.toString("base64"), FILE_URL, UPLOAD_DIR });

const token = (isi, opsi = {}, k = kunci) => jwt.sign(isi, k, { algorithm: "HS512", expiresIn: "1h", ...opsi });
const PETUGAS = token({ sub: "petugas", role: 6, userId: 9 });
const ALFA = token({ sub: "alfa", role: 4, kodeTrader: 41, userId: 7 }); // pasangannya KODE_TRADER 500
const BETA = token({ sub: "beta", role: 5, kodeTrader: 77, userId: 8 }); // pasangannya KODE_TRADER 600

// Jawaban layanan trader SiapMutu tiruan, per kodeTrader login.
const npwpSiapMutu = { 41: "01.234.567.8-901.000", 77: "02.345.678.9-012.000" };

const konteks = {}; // diisi saat before: { models }
const dipanggil = [];
let alamat;

// Mengirim permintaan dan memastikan kode statusnya. Mengembalikan isi JSON (atau Buffer untuk berkas).
async function minta(status, metode, url, tok, body, headers = {}) {
  const r = await fetch(alamat + url, {
    method: metode,
    headers: { ...(tok && { Authorization: `Bearer ${tok}` }), ...(body && { "Content-Type": "application/json" }), ...headers },
    body: body && JSON.stringify(body),
  });
  const json = r.headers.get("content-type")?.includes("json");
  const isi = json ? await r.json() : Buffer.from(await r.arrayBuffer());
  assert.equal(r.status, status, `${metode} ${url} -> ${r.status} ${json ? JSON.stringify(isi) : ""}`);
  if (r.ok) dipanggil.push(`${metode} ${url.split("?")[0]}`);
  return isi;
}

const pastikanPdf = (isi) => assert.equal(isi.subarray(0, 5).toString(), "%PDF-");

// Argumen (opsional): fungsi tambahan yang dijalankan setelah semuanya siap.
function siapkan(lalu) {
  let db, server, layanan;
  before(async () => {
    layanan = http.createServer((req, res) => {
      const npwp = npwpSiapMutu[req.url.split("/").pop()];
      res.statusCode = npwp ? 200 : 500;
      res.end(JSON.stringify({ data: { npwp } }));
    });
    await new Promise((ok) => layanan.listen(0, "127.0.0.1", ok));
    process.env.USER_API_URL = `http://127.0.0.1:${layanan.address().port}`;

    db = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASS });
    await db.query(`CREATE DATABASE ${DB} CHARACTER SET utf8mb4`);
    konteks.models = require("../src/models");
    await konteks.models.sequelize.sync();
    await konteks.models.MTrader.bulkCreate([
      { KODE_TRADER: 500, NAMA: "PT ALFA", NPWP: "01.234.567.8-901.000", FILE_ID: "x" },
      { KODE_TRADER: 600, NAMA: "PT BETA", NPWP: "02.345.678.9-012.000", FILE_ID: "x" },
    ]);
    server = require("../server").listen(0, "127.0.0.1");
    await new Promise((ok) => server.once("listening", ok));
    alamat = `http://127.0.0.1:${server.address().port}`;
    await lalu?.();
  });
  after(async () => {
    server?.closeAllConnections();
    server?.close();
    layanan?.closeAllConnections();
    layanan?.close();
    await konteks.models?.sequelize.close();
    await db?.query(`DROP DATABASE IF EXISTS ${DB}`);
    await db?.end();
    fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
  });
}

// Mencatat ALFA (500) dan BETA (600) sebagai sudah cocok, tanpa lewat API.
const cocokkanAkun = () =>
  konteks.models.TNoregTrader.bulkCreate([
    { KODE_TRADER: 500, KODE_TRADER_LOGIN: 41, NPWP: "012345678901000", USER_CREATE: "uji", DATE_CREATE: new Date() },
    { KODE_TRADER: 600, KODE_TRADER_LOGIN: 77, NPWP: "023456789012000", USER_CREATE: "uji", DATE_CREATE: new Date() },
  ]);

// Uji penutup tiap berkas: gagal bila ada rute yang belum pernah berhasil dipanggil
// atau belum dijelaskan di API.md. Rute baru otomatis ikut ditagih.
function semuaRuteDiuji(...nama) {
  test("Kelengkapan: semua rute sudah diuji dan dijelaskan di API.md", () => {
    const keterangan = fs.readFileSync(path.join(__dirname, "../API.md"), "utf8");
    for (const n of nama) {
      for (const { route } of require(`../src/routes/${n}`).stack) {
        if (!route) continue;
        const url = `/api/${n}${route.path}`.replace(/\/$/, "");
        const pola = url.replace(/\./g, "\\.").replace(/:\w+/g, "[^/]+");
        for (const m of Object.keys(route.methods)) {
          const rute = `${m.toUpperCase()} ${url}`;
          assert.ok(dipanggil.some((d) => new RegExp(`^${m.toUpperCase()} ${pola}$`).test(d)), `Belum diuji: ${rute}`);
          assert.ok(keterangan.includes(`\`${rute}\``), `Belum ada di API.md: ${rute}`);
        }
      }
    }
  });
}

// Isian POST/PUT /api/permohonan yang sah; bagian tertentu bisa diganti.
const BERKAS = `${FILE_URL}/view/11111111-2222-4333-8444-555555555555/contoh.pdf`;
const isiPermohonan = (ganti = {}) => ({
  kodeNegara: "JP",
  namaUPI: "PT ALFA",
  pemilikPenanggungJawab: "Budi",
  alamat: "Jl. Uji No. 1",
  email: "uji@example.com",
  jenisProduk: ["Fresh", "Frozen"],
  dokumen: [
    { kode: "1009", namaFile: BERKAS, nomor: "HACCP/1", tanggalTerbit: "2026-01-01", masaBerlaku: "2027-01-01", grade: "A", jenisProdukHaccp: "Tuna" },
    { kode: "1011", namaFile: BERKAS },
    { kode: "1012", namaFile: BERKAS },
  ],
  ...ganti,
});

module.exports = { siapkan, cocokkanAkun, semuaRuteDiuji, minta, pastikanPdf, isiPermohonan, token, konteks, npwpSiapMutu, UPLOAD_DIR, PETUGAS, ALFA, BETA };
