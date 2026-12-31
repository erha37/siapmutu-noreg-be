// Pencocokan akun pelaku usaha dengan m_trader lewat NPWP.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { siapkan, semuaRuteDiuji, minta, token, npwpSiapMutu, PETUGAS, ALFA, BETA } = require("./siapkan");

siapkan();

test("Petugas tidak memakai pencocokan (403)", () => minta(403, "GET", "/api/trader", PETUGAS));

test("Sebelum dicocokkan: status cocok=false dan permohonan tertutup (403)", async () => {
  assert.deepEqual(await minta(200, "GET", "/api/trader", ALFA), { cocok: false, perusahaan: [] });
  await minta(403, "GET", "/api/permohonan", ALFA);
});

test("NPWP tidak sah ditolak (400)", async () => {
  for (const npwp of ["", "123", "abc", "000000000000000", null]) await minta(400, "POST", "/api/trader/cari", ALFA, { npwp });
});

test("NPWP perusahaan lain ditolak tanpa menyebut namanya (403)", async () => {
  for (const url of ["/api/trader/cari", "/api/trader"]) {
    const r = await minta(403, "POST", url, ALFA, { npwp: "02.345.678.9-012.000" });
    assert.ok(!r.error.includes("BETA"));
  }
});

test("Layanan SiapMutu gagal: pencocokan ditolak (502)", () =>
  minta(502, "POST", "/api/trader", token({ sub: "x", role: 4, kodeTrader: 99 }), { npwp: "012345678901000" }));

test("NPWP sama dengan SiapMutu tetapi tidak ada di m_trader (404)", async () => {
  npwpSiapMutu[88] = "033334444455555";
  await minta(404, "POST", "/api/trader/cari", token({ sub: "x", role: 4, kodeTrader: 88 }), { npwp: "033334444455555" });
});

test("POST /api/trader/cari: menampilkan nama perusahaan tanpa menyimpan (NPWP 16 digit)", async () => {
  assert.deepEqual(await minta(200, "POST", "/api/trader/cari", ALFA, { npwp: "0012345678901000" }), { perusahaan: ["PT ALFA"] });
  assert.equal((await minta(200, "GET", "/api/trader", ALFA)).cocok, false);
});

test("POST /api/trader: tersimpan sekali, lalu permohonan terbuka", async () => {
  await minta(201, "POST", "/api/trader", ALFA, { npwp: "01.234.567.8-901.000" });
  assert.deepEqual(await minta(200, "GET", "/api/trader", ALFA), { cocok: true, perusahaan: ["PT ALFA"] });
  await minta(200, "GET", "/api/permohonan", ALFA);
  await minta(409, "POST", "/api/trader", ALFA, { npwp: "01.234.567.8-901.000" });
});

test("Perusahaan yang sudah dicocokkan tidak bisa diambil akun lain (409)", async () => {
  npwpSiapMutu[77] = npwpSiapMutu[41];
  const r = await minta(409, "POST", "/api/trader", BETA, { npwp: "012345678901000" });
  assert.match(r.error, /akun lain/);
});

semuaRuteDiuji("trader");
