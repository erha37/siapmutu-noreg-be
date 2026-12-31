// Token login, peran, health, meta, dan dokumen lama.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { siapkan, cocokkanAkun, semuaRuteDiuji, minta, token, konteks, UPLOAD_DIR, PETUGAS, ALFA, BETA } = require("./siapkan");

siapkan();

test("Token: semua kelompok API menolak permintaan tanpa token (401)", async () => {
  for (const p of ["health", "meta", "trader", "permohonan", "surat", "dokumen/2026/01/a.pdf"]) await minta(401, "GET", `/api/${p}`);
});

test("Token: kunci salah, kedaluwarsa, algoritma lain, dan tanpa sub ditolak (401)", async () => {
  const isi = { sub: "x", role: 6 };
  await minta(401, "GET", "/api/meta", token(isi, {}, crypto.randomBytes(64)));
  await minta(401, "GET", "/api/meta", token(isi, { expiresIn: -10 }));
  await minta(401, "GET", "/api/meta", token(isi, { algorithm: "HS256" }));
  await minta(401, "GET", "/api/meta", token({ role: 6 }));
});

test("Peran: tanpa role 401, role tidak dikenal 403, header tidak mengalahkan token", async () => {
  await minta(401, "GET", "/api/permohonan", token({ sub: "x" }));
  await minta(403, "GET", "/api/permohonan", token({ sub: "x", role: 99 }));
  await minta(403, "GET", "/api/surat?jenis=SURAT", ALFA, null, { "X-User-Role": "1" });
});

test("GET /api/health: database tersambung", async () => {
  assert.equal((await minta(200, "GET", "/api/health", PETUGAS)).ok, true);
});

test("GET /api/meta: tahap, dokumen wajib, dan aturan khusus negara", async () => {
  const m = await minta(200, "GET", "/api/meta", PETUGAS);
  assert.deepEqual(m.dokumenWajib.map((d) => d.kode), ["1009", "1011", "1012"]);
  assert.equal(m.negaraKhusus.VN.appendix, true);
  assert.equal(m.stages.length, 12);
});

test("GET /api/dokumen: berkas lama hanya untuk petugas dan pemiliknya", async () => {
  await cocokkanAkun();
  const { TNoreg, TNoregDoc } = konteks.models;
  const r = await TNoreg.create({ NOREG_NO: "REG-LAMA", KODE_TRADER: 500, NOREG_STATUS: "NR02" });
  await TNoregDoc.create({ NOREG_ID: r.NOREG_ID, NOREG_DOC_CODE: "1011", NOREG_DOC_FILE: "2026/01/abc.pdf" });
  fs.mkdirSync(path.join(UPLOAD_DIR, "2026/01"), { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, "2026/01/abc.pdf"), "isi berkas");
  for (const t of [PETUGAS, ALFA]) assert.equal(String(await minta(200, "GET", "/api/dokumen/2026/01/abc.pdf", t)), "isi berkas");
  await minta(404, "GET", "/api/dokumen/2026/01/abc.pdf", BETA);
  await minta(404, "GET", "/api/dokumen/2026/01/tidakada.pdf", PETUGAS);
  await minta(404, "GET", "/api/dokumen/2026/01/..%2F..%2F.env", PETUGAS);
});

semuaRuteDiuji("health", "meta", "dokumen");
