// Ringkasan dashboard: kelompok status, kluster negara/provinsi, filter bulan/tahun, dan batas perusahaan.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { siapkan, cocokkanAkun, semuaRuteDiuji, minta, konteks, PETUGAS, ALFA, BETA } = require("./siapkan");

const baris = (NOREG_STATUS, tgl, NOREG_NEG, NOREG_UPI_PROP, KODE_TRADER = 500) => ({
  NOREG_NO: "REG",
  NOREG_STATUS,
  NOREG_TGL: tgl ? new Date(`${tgl}+07:00`) : new Date(),
  NOREG_NEG,
  NOREG_UPI_PROP,
  KODE_TRADER,
});

siapkan(async () => {
  await cocokkanAkun();
  await konteks.models.TNoreg.bulkCreate([
    baris("NR02", "2024-01-01T00:00:00", "CN", "3100"),
    baris("NR04", "2024-01-31T23:59:59", "CN)", "31"), // kode rusak ikut kelompok yang benar
    baris("NR07", "2024-02-01T00:00:00", "VN", "3500", 600),
    baris("NR03", "2024-12-31T23:59:59", "CN", "3100"),
    baris("NR06", "2024-12-01T00:00:00", "-97", "-799"),
    baris("NR08", "2024-06-01T00:00:00", "EU", "9200"),
    baris("NR01", "2024-06-01T00:00:00", "CN", "3100"),
    baris("NR10", "2024-06-01T00:00:00", "CN", "3100"),
    baris("NR02", "2023-12-31T23:59:59", "CN", "3100"),
    baris("NR02", null, "CN", "3100"), // hari ini
  ]);
});

test("GET /api/dashboard: setahun penuh, per kelompok, negara, dan provinsi", async () => {
  const d = await minta(200, "GET", "/api/dashboard?tahun=2024", PETUGAS);
  assert.deepEqual(d.ringkasan, { masuk: 1, proses: 2, terbit: 2, suspend: 1 });
  assert.equal(d.lainnya, 2);
  assert.deepEqual(d.negara[0], { nama: "Tiongkok", masuk: 1, proses: 1, terbit: 1, suspend: 0, total: 3 });
  assert.deepEqual(d.negara.map((n) => n.nama).sort(), ["Tidak diketahui", "Tiongkok", "Uni Eropa", "Vietnam"]);
  assert.deepEqual(d.provinsi.map((p) => [p.nama, p.total]), [["DKI Jakarta", 3], ["Jawa Timur", 1], ["Kode 9200", 1], ["Tidak diketahui", 1]]);
  assert.equal(d.tahunTersedia.at(-1), 2023);
});

test("GET /api/dashboard: filter bulan memakai batas bulan WIB", async () => {
  const jumlah = async (bulan) => (await minta(200, "GET", `/api/dashboard?tahun=2024&bulan=${bulan}`, PETUGAS)).ringkasan;
  assert.deepEqual(await jumlah(1), { masuk: 1, proses: 1, terbit: 0, suspend: 0 });
  assert.deepEqual(await jumlah(2), { masuk: 0, proses: 1, terbit: 0, suspend: 0 });
  assert.deepEqual(await jumlah(12), { masuk: 0, proses: 0, terbit: 2, suspend: 0 });
});

test("GET /api/dashboard: tanpa filter memakai tahun berjalan", async () => {
  const d = await minta(200, "GET", "/api/dashboard", PETUGAS);
  assert.equal(d.tahun, d.tahunTersedia[0]);
  assert.equal(d.bulan, null);
  assert.equal(d.ringkasan.masuk, 1);
});

test("GET /api/dashboard: pelaku usaha hanya menghitung permohonannya", async () => {
  assert.deepEqual((await minta(200, "GET", "/api/dashboard?tahun=2024", BETA)).ringkasan, { masuk: 0, proses: 1, terbit: 0, suspend: 0 });
  assert.equal((await minta(200, "GET", "/api/dashboard?tahun=2024", ALFA)).ringkasan.proses, 1);
});

test("GET /api/dashboard: filter tidak sah ditolak (400), tanpa token 401", async () => {
  for (const q of ["tahun=abc", "tahun=24", "tahun=2024&bulan=13", "bulan=0", "tahun=2024&tahun=2025"]) {
    await minta(400, "GET", `/api/dashboard?${q}`, PETUGAS);
  }
  await minta(401, "GET", "/api/dashboard");
});

semuaRuteDiuji("dashboard");
