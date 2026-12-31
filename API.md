# Keterangan API

Alamat dasar: `http://localhost:4000`. Isi permintaan dan jawaban berupa JSON, kecuali PDF dan berkas.

## Aturan umum

- **Token wajib** di semua alamat: `Authorization: Bearer <JWT login SiapMutu>`.
- **Petugas** = role 1, 2, 3, 6, 7, 11, 12. **Pelaku usaha** = role 4, 5; hanya melihat permohonan perusahaannya
  dan harus mencocokkan NPWP lebih dahulu.
- Penolakan dari aplikasi berbentuk `{ "error": "penjelasan" }`:

| Kode | Arti |
| --- | --- |
| 400 | Isian kurang atau tidak sah |
| 401 | Token tidak ada, tidak sah, atau kedaluwarsa |
| 403 | Peran tidak berhak, akun belum dicocokkan, atau NPWP berbeda |
| 404 | Data tidak ada, atau milik perusahaan lain |
| 409 | Aksi tidak sesuai dengan tahap/status saat ini, atau data sudah dipakai |
| 500 | Kesalahan server (rinciannya di terminal backend) |
| 502 | Layanan trader SiapMutu tidak dapat diperiksa |

## Umum

| Alamat | Akses | Keterangan |
| --- | --- | --- |
| `GET /api/health` | Semua | Memeriksa koneksi database |
| `GET /api/meta` | Semua | Aturan formulir: tahap, jenis produk, dokumen wajib, dan syarat khusus negara |
| `GET /api/dokumen/:y/:m/:nama` | Petugas, pemilik | Berkas lama di `backend/uploads`. Berkas baru dibuka langsung dari file server |

## Pencocokan perusahaan (`/api/trader`)

Khusus pelaku usaha. NPWP harus sama dengan NPWP akun di layanan SiapMutu.

| Alamat | Isi permintaan | Keterangan |
| --- | --- | --- |
| `GET /api/trader` | - | Status pencocokan: `{ cocok, perusahaan }` |
| `POST /api/trader/cari` | `{ npwp }` | Menampilkan nama perusahaan; belum menyimpan |
| `POST /api/trader` | `{ npwp }` | Menyimpan pencocokan; hanya sekali per kodeTrader login |

## Dashboard

| Alamat | Akses | Keterangan |
| --- | --- | --- |
| `GET /api/dashboard` | Semua | Jumlah permohonan menurut tanggal pengajuan. Query opsional: `tahun` (bawaan: tahun berjalan), `bulan` (1-12; kosong = setahun) |

Jawaban: `{ tahun, bulan, tahunTersedia, ringkasan, lainnya, negara, provinsi }`. `ringkasan` dan tiap baris
`negara`/`provinsi` memuat `masuk` (NR02), `proses` (NR04, NR07), `terbit` (NR03, NR06), dan `suspend` (NR08).
Status lain hanya dijumlah di `lainnya`. Pelaku usaha hanya menghitung permohonan perusahaannya.

## Permohonan (`/api/permohonan`)

`:id` adalah nomor permohonan, mis. `REG-202612300002`.

| Alamat | Akses | Keterangan |
| --- | --- | --- |
| `GET /api/permohonan` | Semua | Daftar. Query opsional: `q`, `status` (label, pisahkan koma), `stage` (mis. `2,3`), `page`, `size` (maks. 100) |
| `POST /api/permohonan` | Semua | Mengajukan permohonan (contoh di bawah) |
| `GET /api/permohonan/:id` | Petugas, pemilik | Rincian, dokumen, appendix, dan riwayat |
| `PUT /api/permohonan/:id` | Petugas, pemilik | Memperbaiki lalu mengajukan ulang; hanya status Draft atau Dikembalikan |
| `GET /api/permohonan/:id/appendix.pdf` | Petugas, pemilik | Cetakan Appendix 3 (PDF) |
| `POST /api/permohonan/:id/transisi` | Lihat tabel aksi | Memindahkan tahap: `{ action, catatan, extra }` |

Contoh isi `POST` dan `PUT`:

```json
{
  "kodeNegara": "VN",
  "namaUPI": "PT Contoh",
  "pemilikPenanggungJawab": "Budi",
  "alamat": "Jl. Contoh No. 1",
  "email": "contoh@example.com",
  "jenisProduk": ["Fresh", "Frozen"],
  "dokumen": [
    {
      "kode": "1009",
      "namaFile": "<FILE_URL>/view/<fileId>/haccp.pdf",
      "nomor": "HACCP/1",
      "tanggalTerbit": "2026-01-01",
      "masaBerlaku": "2027-01-01",
      "grade": "A",
      "jenisProdukHaccp": "Tuna"
    },
    { "kode": "1011", "namaFile": "<FILE_URL>/view/<fileId>/permohonan.pdf" },
    { "kode": "1012", "namaFile": "<FILE_URL>/view/<fileId>/pernyataan.pdf" }
  ],
  "appendix3": { "products": "Frozen tuna" }
}
```

- Opsional: `negaraTujuan`, `kodeUpt`, `upiId`, `provinsi`, `kotaKabupaten`, `telp`, `fax`.
- Kode dokumen tambahan per negara dan negara yang wajib `appendix3` dapat dilihat di `GET /api/meta`.
- Pada `PUT`, sertakan `id` dokumen lama untuk mempertahankannya; dokumen lama yang tidak dikirim akan dihapus.

| `action` | Tahap | Akses | Isian |
| --- | --- | --- | --- |
| `sesuai` | 2 | Petugas | - |
| `tidak_sesuai` | 2 | Petugas | `catatan` wajib |
| `kembalikan` | 3 | Petugas | `catatan` wajib |
| `batalkan` | 1-10 | Petugas, pemilik | `catatan` wajib; keluarkan dahulu dari surat yang belum dikirim atau nodin |
| `lanjut` | 10 | Petugas | `extra.noSertifikat` wajib; opsional `extra.masaBerlakuSertifikat`, `ttdNama`, `ttdJabatan`, `ttdJabatanEn`, `ttdTempat` |

## Surat dan nota dinas (`/api/surat`)

Khusus petugas. `jenis` = `SURAT` (ke negara tujuan) atau `NODIN` (ke Kepala BPPMHKP). `:id` adalah id surat.
`noregIds` berisi `noregId` (angka) dari daftar permohonan, bukan nomor `REG-...`.

| Alamat | Isi permintaan | Keterangan |
| --- | --- | --- |
| `GET /api/surat/template` | Query `jenis`, `negara` | Redaksi baku |
| `GET /api/surat/kandidat` | Query `jenis`, `negara` (opsional) | Permohonan yang siap dimasukkan; tanpa `negara` berupa jumlah per negara |
| `GET /api/surat` | Query `jenis`, `status` (opsional) | Daftar surat |
| `POST /api/surat` | `{ jenis, kodeNegara, noregIds, ...isi surat }` | Membuat konsep untuk satu negara |
| `GET /api/surat/:id` | - | Rincian surat dan permohonannya |
| `PUT /api/surat/:id` | `{ noregIds, ...isi surat }` | Mengubah konsep; hanya `DRAFT` atau `REVISI` |
| `DELETE /api/surat/:id` | - | Menghapus konsep `DRAFT` atau `REVISI`; permohonannya bisa dipilih lagi |
| `GET /api/surat/:id/pdf` | - | Cetakan surat atau nodin (PDF) |
| `POST /api/surat/:id/aksi` | `{ aksi, catatan, ... }` | Memindahkan status surat (tabel di bawah) |
| `POST /api/surat/:id/noreg` | `{ items: [{ noregId, nomor }] }` | Mengisi No. Reg dari negara tujuan, setelah balasan dicatat |
| `POST /api/surat/:id/tolak-negara` | `{ noregIds, catatan }` | Mencatat permohonan yang ditolak negara tujuan, setelah balasan dicatat |

Isi surat (semuanya opsional, bawaannya dari template): `negara`, `nomor`, `tanggal`, `lampiran`, `perihal`,
`kepada`, `dari`, `pembuka`, `penutup`, `ttdNama`, `ttdJabatan`, `ttdTempat`.

| `aksi` | Dari | Menjadi | Isian |
| --- | --- | --- | --- |
| `ajukan` | DRAFT, REVISI | DIAJUKAN | - |
| `rekomendasi` | DIAJUKAN | DIREKOMENDASI | - |
| `tolak` | DIAJUKAN | REVISI | `catatan` wajib |
| `setujui` | DIREKOMENDASI | DISETUJUI | `ttdNama`, `ttdJabatan` opsional |
| `tolak_persetujuan` | DIREKOMENDASI | REVISI | `catatan` wajib |
| `kirim` | DISETUJUI (nodin: DRAFT, REVISI) | DIKIRIM | `nomor` dan `tanggal` wajib bila belum diisi |
| `balasan` | DIKIRIM | DIKIRIM | `tglBalasan` wajib, `noBalasan` opsional; hanya sekali |

Nodin hanya mengenal aksi `kirim`.

## Menjalankan uji API

```bash
npm test                          # semua
node --test tests/surat.test.js   # satu kelompok saja
```

Backend tidak perlu dijalankan, tetapi MySQL lokal harus aktif dan akunnya boleh membuat database. Tiap berkas uji
membuat database sementara `noreg_uji_<angka>` lalu menghapusnya; `ppkonline` tidak disentuh. Bila uji dihentikan paksa
(Ctrl+C), database sementara itu bisa tertinggal dan aman dihapus.

| Berkas | Yang diuji |
| --- | --- |
| `tests/umum.test.js` | Token, peran, health, meta, dokumen lama |
| `tests/trader.test.js` | Pencocokan NPWP |
| `tests/dashboard.test.js` | Ringkasan, kluster negara/provinsi, filter bulan dan tahun |
| `tests/permohonan.test.js` | Pengajuan, perbaikan, verifikasi, pembatalan, appendix |
| `tests/surat.test.js` | Konsep surat, persetujuan, balasan, No. Reg, nodin, sertifikat |
| `tests/siapkan.js` | Persiapan bersama (bukan uji) |

Layanan trader SiapMutu dan token pada uji ini adalah tiruan. Rute baru wajib diuji dan ditulis di berkas ini;
bila belum, `npm test` gagal.
