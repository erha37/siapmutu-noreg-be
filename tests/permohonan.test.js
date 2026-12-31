// Pengajuan, perbaikan, verifikasi, dan pembatalan permohonan.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { siapkan, cocokkanAkun, semuaRuteDiuji, minta, pastikanPdf, isiPermohonan, konteks, PETUGAS, ALFA, BETA } = require("./siapkan");

siapkan(cocokkanAkun);

const ajukan = (ganti, tok = ALFA) => minta(201, "POST", "/api/permohonan", tok, isiPermohonan(ganti));
const transisi = (status, id, body, tok = PETUGAS) => minta(status, "POST", `/api/permohonan/${id}/transisi`, tok, body);

test("POST /api/permohonan: tersimpan, pemilik mengikuti akun login, nomor tidak kembar", async () => {
  const a = await ajukan({ kodeTrader: 600 });
  assert.match(a.id, /^REG-\d{12}$/);
  assert.equal(a.stage, 2);
  assert.equal(a.dokumen.length, 3);
  const baris = await konteks.models.TNoreg.findOne({ where: { NOREG_NO: a.id } });
  assert.equal(baris.KODE_TRADER, 500);
  const dua = await Promise.all([ajukan(), ajukan()]);
  assert.notEqual(dua[0].id, dua[1].id);
});

test("POST /api/permohonan: isian tidak lengkap atau tidak sah ditolak (400)", async () => {
  const dok = isiPermohonan().dokumen;
  const salah = [
    { kodeNegara: "" },
    { namaUPI: "" },
    { namaUPI: "x".repeat(51) },
    { jenisProduk: [] },
    { upiId: "abc" },
    { dokumen: dok.slice(1) },
    { dokumen: [{ ...dok[0], grade: "Z" }, dok[1], dok[2]] },
    { dokumen: [{ ...dok[0], masaBerlaku: "2025-01-01" }, dok[1], dok[2]] },
    { dokumen: [dok[0], dok[1], { kode: "1012", namaFile: "http://situs-lain.test/a.pdf" }] },
    { kodeNegara: "CN" }, // dokumen khusus China belum ada
    { kodeNegara: "VN" }, // appendix belum diisi
  ];
  for (const s of salah) await minta(400, "POST", "/api/permohonan", ALFA, isiPermohonan(s));
});

test("GET /api/permohonan: pelaku usaha hanya melihat miliknya, petugas melihat semua", async () => {
  const b = await ajukan({ namaUPI: "PT BETA" }, BETA);
  const alfa = await minta(200, "GET", "/api/permohonan", ALFA);
  assert.equal(alfa.total, 3);
  assert.ok(!alfa.items.some((i) => i.id === b.id));
  assert.equal((await minta(200, "GET", "/api/permohonan", PETUGAS)).total, 4);
});

test("GET /api/permohonan: pencarian, status, tahap, dan halaman", async () => {
  assert.equal((await minta(200, "GET", "/api/permohonan?q=BETA", PETUGAS)).total, 1);
  assert.equal((await minta(200, "GET", "/api/permohonan?stage=2&size=1&page=2", PETUGAS)).items.length, 1);
  assert.equal((await minta(200, "GET", "/api/permohonan?status=Selesai", PETUGAS)).total, 0);
  await minta(400, "GET", "/api/permohonan?status=ngawur", PETUGAS);
  await minta(400, "GET", "/api/permohonan?stage=x", PETUGAS);
});

test("Permohonan milik perusahaan lain dianggap tidak ada (404) di semua rute /:id", async () => {
  const { id } = await ajukan();
  await minta(200, "GET", `/api/permohonan/${id}`, ALFA);
  await minta(404, "GET", `/api/permohonan/${id}`, BETA);
  await minta(404, "PUT", `/api/permohonan/${id}`, BETA, isiPermohonan());
  await minta(404, "GET", `/api/permohonan/${id}/appendix.pdf`, BETA);
  await transisi(404, id, { action: "batalkan", catatan: "x" }, BETA);
  await minta(404, "GET", "/api/permohonan/REG-TIDAK-ADA", PETUGAS);
});

test("GET /:id/appendix.pdf: PDF untuk Vietnam, 404 bila tanpa appendix", async () => {
  const vn = await ajukan({ kodeNegara: "VN", appendix3: { products: "Frozen tuna" } });
  assert.equal(vn.appendix3.haccpApprovalNumber, "HACCP/1 (Tuna)");
  pastikanPdf(await minta(200, "GET", `/api/permohonan/${vn.id}/appendix.pdf`, ALFA));
  await minta(404, "GET", `/api/permohonan/${(await ajukan()).id}/appendix.pdf`, ALFA);
});

test("Verifikasi: dikembalikan (catatan wajib), diperbaiki lewat PUT, sesuai, lalu dikembalikan dari tahap 3", async () => {
  const { id, dokumen } = await ajukan();
  await minta(409, "PUT", `/api/permohonan/${id}`, ALFA, isiPermohonan()); // belum dikembalikan
  await transisi(403, id, { action: "sesuai" }, ALFA);
  await transisi(400, id, { action: "tidak_sesuai" });
  assert.equal((await transisi(200, id, { action: "tidak_sesuai", catatan: "Alamat salah" })).status, "Dikembalikan");
  // Dokumen lama dipertahankan dengan mengirim id-nya.
  const lama = isiPermohonan().dokumen.map((d) => ({ ...d, id: dokumen.find((x) => x.kode === d.kode).id }));
  const baru = await minta(200, "PUT", `/api/permohonan/${id}`, ALFA, isiPermohonan({ alamat: "Alamat baru", dokumen: lama }));
  assert.equal(baru.alamat, "Alamat baru");
  assert.deepEqual(baru.dokumen.map((d) => d.id), dokumen.map((d) => d.id));
  assert.equal((await transisi(200, id, { action: "sesuai" })).stage, 3);
  await transisi(409, id, { action: "sesuai" });
  assert.equal((await transisi(200, id, { action: "kembalikan", catatan: "Ada yang terlewat" })).status, "Dikembalikan");
});

test("Pembatalan: alasan wajib, boleh oleh pemilik, dan bersifat akhir", async () => {
  const { id } = await ajukan();
  await transisi(400, id, { action: "batalkan" }, ALFA);
  const r = await transisi(200, id, { action: "batalkan", catatan: "Tidak jadi" }, ALFA);
  assert.equal(r.status, "Dibatalkan");
  assert.equal(r.history.at(-1).catatan, "Tidak jadi");
  await transisi(409, id, { action: "batalkan", catatan: "lagi" }, ALFA);
});

semuaRuteDiuji("permohonan");
