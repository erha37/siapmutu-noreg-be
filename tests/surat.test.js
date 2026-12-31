// Konsep surat, persetujuan, balasan negara tujuan, nota dinas, sampai sertifikat.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { siapkan, cocokkanAkun, semuaRuteDiuji, minta, pastikanPdf, isiPermohonan, PETUGAS, ALFA } = require("./siapkan");

siapkan(cocokkanAkun);

// Permohonan yang sudah lolos verifikasi (tahap 3), siap dimasukkan ke surat.
async function siapSurat(ganti) {
  const p = await minta(201, "POST", "/api/permohonan", ALFA, isiPermohonan(ganti));
  return minta(200, "POST", `/api/permohonan/${p.id}/transisi`, PETUGAS, { action: "sesuai" });
}
const buat = (status, noregIds, ganti = {}) => minta(status, "POST", "/api/surat", PETUGAS, { jenis: "SURAT", kodeNegara: "JP", noregIds, ...ganti });
const aksi = (status, id, nama, body = {}) => minta(status, "POST", `/api/surat/${id}/aksi`, PETUGAS, { aksi: nama, ...body });
const tahap = async (p) => (await minta(200, "GET", `/api/permohonan/${p.id}`, PETUGAS)).stage;

test("Menu surat tertutup untuk pelaku usaha (403)", () => minta(403, "GET", "/api/surat?jenis=SURAT", ALFA));

test("GET /api/surat/template: redaksi baku surat dan nodin", async () => {
  assert.match((await minta(200, "GET", "/api/surat/template?jenis=SURAT&negara=JP", PETUGAS)).perihal, /Japan/);
  assert.match((await minta(200, "GET", "/api/surat/template?jenis=NODIN&negara=JP", PETUGAS)).perihal, /Jepang/);
  await minta(400, "GET", "/api/surat/template?jenis=LAIN", PETUGAS);
});

test("Konsep: kandidat, buat, ubah isi dan daftar permohonan, lalu hapus", async () => {
  const [a, b, kr] = [await siapSurat(), await siapSurat(), await siapSurat({ kodeNegara: "KR" })];
  const ringkas = await minta(200, "GET", "/api/surat/kandidat?jenis=SURAT", PETUGAS);
  assert.equal(ringkas.find((r) => r.kode === "JP").jumlah, 2);
  assert.equal((await minta(200, "GET", "/api/surat/kandidat?jenis=SURAT&negara=JP", PETUGAS)).length, 2);

  await buat(400, []);
  await buat(400, [a.noregId, kr.noregId]); // satu surat hanya satu negara
  const s = await buat(201, [a.noregId]);
  assert.equal(s.status, "DRAFT");
  await buat(409, [a.noregId]); // sudah dipakai surat lain
  assert.equal((await minta(200, "GET", "/api/surat?jenis=SURAT&status=DRAFT", PETUGAS))[0].jumlah, 1);

  const ubah = await minta(200, "PUT", `/api/surat/${s.id}`, PETUGAS, { perihal: "Perihal uji", noregIds: [b.noregId] });
  assert.equal(ubah.perihal, "Perihal uji");
  assert.deepEqual(ubah.items.map((i) => i.id), [b.id]);

  await minta(200, "GET", `/api/surat/${s.id}`, PETUGAS);
  await minta(200, "DELETE", `/api/surat/${s.id}`, PETUGAS);
  await minta(404, "GET", `/api/surat/${s.id}`, PETUGAS);
  assert.equal((await minta(200, "GET", "/api/surat/kandidat?jenis=SURAT&negara=JP", PETUGAS)).length, 2);
});

test("Persetujuan: penolakan Ketua Tim dan Kepala Pusat mengembalikan konsep ke REVISI", async () => {
  const s = await buat(201, [(await siapSurat()).noregId]);
  await aksi(409, s.id, "setujui"); // belum diajukan
  await aksi(200, s.id, "ajukan");
  await minta(409, "PUT", `/api/surat/${s.id}`, PETUGAS, { noregIds: [1] });
  await minta(409, "DELETE", `/api/surat/${s.id}`, PETUGAS);
  await aksi(400, s.id, "tolak"); // catatan wajib
  assert.equal((await aksi(200, s.id, "tolak", { catatan: "Perbaiki" })).status, "REVISI");
  await aksi(200, s.id, "ajukan");
  await aksi(200, s.id, "rekomendasi");
  assert.equal((await aksi(200, s.id, "tolak_persetujuan", { catatan: "Perbaiki lagi" })).status, "REVISI");
  await aksi(409, s.id, "constructor"); // nama aksi yang tidak dikenal
});

test("Alur lengkap: surat, balasan, No. Reg, ditolak negara, nodin, sertifikat", async () => {
  const [a, b] = [await siapSurat(), await siapSurat()];
  const s = await buat(201, [a.noregId, b.noregId]);
  await minta(409, "POST", `/api/permohonan/${a.id}/transisi`, PETUGAS, { action: "batalkan", catatan: "x" }); // masih dalam konsep
  await aksi(200, s.id, "ajukan");
  assert.equal(await tahap(a), 4);
  await aksi(200, s.id, "rekomendasi");
  assert.equal(await tahap(a), 5);
  await aksi(200, s.id, "setujui", { ttdNama: "Kepala Pusat Uji" });
  assert.equal(await tahap(a), 6);
  await aksi(400, s.id, "kirim"); // nomor dan tanggal wajib
  await aksi(200, s.id, "kirim", { nomor: "S-1/2026", tanggal: "2026-02-01" });
  assert.equal(await tahap(a), 7);
  pastikanPdf(await minta(200, "GET", `/api/surat/${s.id}/pdf`, PETUGAS));

  await minta(409, "POST", `/api/surat/${s.id}/noreg`, PETUGAS, { items: [{ noregId: a.noregId, nomor: "JP-1" }] }); // belum ada balasan
  await aksi(400, s.id, "balasan");
  await aksi(200, s.id, "balasan", { tglBalasan: "2026-03-01", noBalasan: "B-1" });
  await aksi(409, s.id, "balasan", { tglBalasan: "2026-03-01" });
  assert.equal(await tahap(a), 8);

  await minta(400, "POST", `/api/surat/${s.id}/noreg`, PETUGAS, { items: [] });
  await minta(200, "POST", `/api/surat/${s.id}/noreg`, PETUGAS, { items: [{ noregId: a.noregId, nomor: "JP-1" }] });
  assert.equal(await tahap(a), 9);
  await minta(400, "POST", `/api/surat/${s.id}/tolak-negara`, PETUGAS, { noregIds: [b.noregId] }); // alasan wajib
  await minta(409, "POST", `/api/surat/${s.id}/tolak-negara`, PETUGAS, { noregIds: [a.noregId], catatan: "x" }); // sudah punya No. Reg
  await minta(200, "POST", `/api/surat/${s.id}/tolak-negara`, PETUGAS, { noregIds: [b.noregId], catatan: "Tidak memenuhi" });
  assert.equal((await minta(200, "GET", `/api/permohonan/${b.id}`, PETUGAS)).status, "Ditolak Negara");

  await buat(409, [b.noregId], { jenis: "NODIN" });
  const n = await buat(201, [a.noregId], { jenis: "NODIN" });
  await aksi(200, n.id, "kirim", { nomor: "ND-1/2026", tanggal: "2026-04-01" });
  pastikanPdf(await minta(200, "GET", `/api/surat/${n.id}/pdf`, PETUGAS));
  assert.equal(await tahap(a), 10);

  await minta(400, "POST", `/api/permohonan/${a.id}/transisi`, PETUGAS, { action: "lanjut" }); // nomor sertifikat wajib
  const selesai = await minta(200, "POST", `/api/permohonan/${a.id}/transisi`, PETUGAS, {
    action: "lanjut",
    extra: { noSertifikat: "SERT-1", masaBerlakuSertifikat: "2028-01-01" },
  });
  assert.equal(selesai.stage, 11);
  assert.equal(selesai.noRegNegaraTujuan, "JP-1");
  assert.equal(selesai.masaBerlakuSertifikat, "2028-01-01");
});

semuaRuteDiuji("surat");
