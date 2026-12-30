const express = require("express");
const { QueryTypes } = require("sequelize");
const { sequelize, TNoreg, TNoregAppendix, TNoregDoc, TNoregLog } = require("../models");
const {
  STAGES,
  NR,
  STAGE_SQL,
  FROM_SQL,
  STATUS_LABELS,
  deriveStatusLabel,
  DOK_HACCP,
  DOKUMEN_MASTER,
  DOKUMEN_WAJIB,
  NEGARA_KHUSUS,
  JENIS_PRODUK_OPTIONS,
  butuhAppendix,
  namaNegara,
} = require("../workflow/stages");
const { HttpError, wrap, fmtDate, fmtDateTime, isTanggal, cekPanjang, teks } = require("../util");
const { traderAda } = require("../pengguna");
const { berkasValid } = require("./dokumen");
const { pdfAppendix } = require("../pdf/dokumen");

const router = express.Router();

// Berlaku untuk SEMUA rute /:id: permohonan milik pelaku usaha lain dianggap tidak
// ada (404), supaya keberadaannya pun tidak terbaca.
router.param("id", (req, res, next, id) =>
  wrap(async () => {
    const { traders } = req.pengguna;
    if (traders) {
      const rows = await TNoreg.findAll({ attributes: ["KODE_TRADER"], where: { NOREG_NO: id } });
      if (!rows.length || !rows.every((r) => traders.includes(r.KODE_TRADER))) throw new HttpError(404, "Permohonan tidak ditemukan");
    }
    next();
  })(req, res)
);

// Nama isian pada API <-> kolom t_noreg_appendix.
const KOLOM_APPENDIX = {
  products: "APX_PRODUCT",
  farmingProcessingArea: "APX_FARMING",
  farmingHarvestingMethods: "APX_PROCESS",
  feedHandling: "APX_FEED",
  packingTransport: "APX_PACKING",
  ssop: "APX_SSOP",
  gmp: "APX_GMP",
  determinedCcp: "APX_CCP",
  traceabilitySystem: "APX_TAGGING",
  preRequisiteApprovalNumber: "APX_REQUISITE_NO",
  haccpApprovalNumber: "APX_HACCP_NO",
};

const LABEL_NOREG = {
  NOREG_UPI_NAMA: "Nama UPI",
  NOREG_UPI_PEMILIK: "Pemilik/Penanggung Jawab",
  NOREG_UPI_ALAMAT: "Alamat",
  NOREG_UPI_PROP: "Kode provinsi",
  NOREG_UPI_KOTA: "Kode kota/kabupaten",
  NOREG_UPI_TELP: "Telp",
  NOREG_UPI_FAX: "Fax",
  NOREG_UPI_EMAIL: "Email",
  KODE_UPT: "Kode UPT",
  NOREG_REF_NO: "Nomor sertifikat",
};

const produkList = (p) => (p || "").split("#").map((s) => s.trim()).filter(Boolean);

function toListItem(r) {
  return {
    id: r.NOREG_NO,
    noregId: Number(r.NOREG_ID),
    namaUPI: r.NOREG_UPI_NAMA,
    kodeNegara: r.NOREG_NEG,
    negaraTujuan: r.NOREG_TUJUAN || namaNegara(r.NOREG_NEG),
    jenisProduk: produkList(r.NOREG_PRODUCT),
    tglPengajuan: fmtDate(r.NOREG_TGL),
    status: deriveStatusLabel(r.NOREG_STATUS),
    stage: Number(r.STAGE),
  };
}

async function ambilBaris(noregNo, transaction) {
  const [row] = await sequelize.query(
    `SELECT t.*, ${STAGE_SQL} AS STAGE, s.SURAT_ID, s.NOMOR AS SURAT_NOMOR, n.SURAT_ID AS NODIN_ID, n.NOMOR AS NODIN_NOMOR
     ${FROM_SQL} WHERE t.NOREG_NO = :noregNo LIMIT 1`,
    { replacements: { noregNo }, type: QueryTypes.SELECT, transaction }
  );
  if (!row) throw new HttpError(404, "Permohonan tidak ditemukan");
  return row;
}

async function ambilDetail(noregNo) {
  const r = await ambilBaris(noregNo);
  const where = { NOREG_ID: r.NOREG_ID };
  const [dokumen, apx, log] = await Promise.all([
    TNoregDoc.findAll({ where, order: [["NOREG_DOC_CODE", "ASC"], ["NOREG_DOC_ID", "ASC"]] }),
    TNoregAppendix.findOne({ where, order: [["APX_ID", "DESC"]] }),
    TNoregLog.findAll({ where, order: [["LOG_ID", "ASC"]] }),
  ]);
  const stage = Number(r.STAGE);
  const history = log.map((l) => ({ tanggal: fmtDateTime(l.TANGGAL), aktor: l.AKTOR, aksi: l.AKSI, catatan: l.CATATAN || "" }));
  // Permohonan lama (sebelum t_noreg_log ada) tetap menampilkan awal prosesnya.
  if (!history.some((h) => h.aksi.startsWith("Mengajukan permohonan"))) {
    history.unshift({ tanggal: fmtDateTime(r.DATE_CREATE || r.NOREG_TGL), aktor: "UPI / Pelaku Usaha", aksi: "Permohonan dibuat", catatan: "" });
  }

  return {
    ...toListItem(r),
    kodeUpt: r.KODE_UPT,
    upiId: r.NOREG_UPI_ID,
    pemilikPenanggungJawab: r.NOREG_UPI_PEMILIK,
    alamat: r.NOREG_UPI_ALAMAT,
    provinsi: r.NOREG_UPI_PROP,
    kotaKabupaten: r.NOREG_UPI_KOTA,
    telp: r.NOREG_UPI_TELP,
    fax: r.NOREG_UPI_FAX,
    email: r.NOREG_UPI_EMAIL,
    dokumen: dokumen.map((d) => ({
      id: Number(d.NOREG_DOC_ID),
      kode: d.NOREG_DOC_CODE,
      jenis: DOKUMEN_MASTER[d.NOREG_DOC_CODE] || d.NOREG_DOC_CODE,
      namaFile: d.NOREG_DOC_FILE,
      nomor: d.NOREG_DOC_NO,
      tanggalTerbit: fmtDate(d.NOREG_DOC_DATE),
      masaBerlaku: fmtDate(d.NOREG_DOC_EXPIRY),
      grade: d.NOREG_DOC_GRADE,
      jenisProdukHaccp: d.NOREG_DOC_PRODUCT,
    })),
    butuhAppendix: butuhAppendix(r.NOREG_NEG),
    appendix3: apx ? Object.fromEntries(Object.entries(KOLOM_APPENDIX).map(([k, kol]) => [k, apx[kol] || ""])) : null,
    catatan: r.NOREG_NOTE,
    surat: r.SURAT_ID ? { id: Number(r.SURAT_ID), nomor: r.SURAT_NOMOR } : null,
    nodin: r.NODIN_ID ? { id: Number(r.NODIN_ID), nomor: r.NODIN_NOMOR } : null,
    noSuratPermohonan: r.NOREG_SURAT_NO,
    tglKirimSurat: fmtDate(r.NOREG_SURAT_TGL),
    noRegNegaraTujuan: r.NOREG_SERT_NO,
    noSertifikat: r.NOREG_REF_NO,
    tglSertifikat: fmtDate(r.NOREG_SERT_TGL),
    masaBerlakuSertifikat: fmtDate(r.NOREG_SERT_BERLAKU),
    ttd: { nama: r.NOREG_TTD_NAMA, jabatan: r.NOREG_TTD_JABATAN },
    history,
    stageInfo: STAGES.find((s) => s.id === stage),
  };
}

// ---------- GET /api/permohonan?q=&status=A,B&stage=2,3&page=1&size=20 ----------
// Pelaku usaha hanya mendapat permohonan dengan KODE_TRADER miliknya.
router.get(
  "/",
  wrap(async (req, res) => {
    const { q, status, stage } = req.query;
    const size = Math.min(Math.max(parseInt(req.query.size, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const syarat = ["1 = 1"];
    const rep = { size, offset: (page - 1) * size };
    if (req.pengguna.traders) {
      syarat.push("t.KODE_TRADER IN (:traders)");
      rep.traders = req.pengguna.traders;
    }
    if (q) {
      syarat.push("(t.NOREG_NO LIKE :q OR t.NOREG_UPI_NAMA LIKE :q OR t.NOREG_SERT_NO LIKE :q)");
      rep.q = `%${q}%`;
    }
    if (status && status !== "all") {
      const label = String(status).split(",");
      const kode = Object.keys(STATUS_LABELS).filter((k) => label.includes(STATUS_LABELS[k]));
      if (!kode.length) throw new HttpError(400, "Status tidak dikenal");
      syarat.push("t.NOREG_STATUS IN (:kode)");
      rep.kode = kode;
    }
    if (stage) {
      rep.stages = String(stage).split(",").map(Number).filter(Number.isInteger);
      if (!rep.stages.length) throw new HttpError(400, "Tahap tidak dikenal");
      syarat.push(`${STAGE_SQL} IN (:stages)`);
    }
    const where = `WHERE ${syarat.join(" AND ")}`;
    const opsi = { replacements: rep, type: QueryTypes.SELECT };
    const [rows, [{ total }]] = await Promise.all([
      sequelize.query(`SELECT t.*, ${STAGE_SQL} AS STAGE ${FROM_SQL} ${where} ORDER BY t.NOREG_ID DESC LIMIT :size OFFSET :offset`, opsi),
      sequelize.query(`SELECT COUNT(*) AS total ${FROM_SQL} ${where}`, opsi),
    ]);
    res.json({ items: rows.map(toListItem), total: Number(total), page, size });
  })
);

router.get("/:id", wrap(async (req, res) => res.json(await ambilDetail(req.params.id))));

// ---------- GET /api/permohonan/:id/appendix.pdf (cetakan Appendix 3) ----------
router.get(
  "/:id/appendix.pdf",
  wrap(async (req, res) => {
    const r = await ambilBaris(req.params.id);
    const apx = await TNoregAppendix.findOne({ where: { NOREG_ID: r.NOREG_ID }, order: [["APX_ID", "DESC"]] });
    if (!apx) throw new HttpError(404, "Permohonan ini tidak memiliki data Appendix.");
    pdfAppendix(res, { ...apx.get({ plain: true }), NAMA: r.NOREG_UPI_NAMA, ALAMAT: r.NOREG_UPI_ALAMAT });
  })
);

// ---------- Validasi & penyimpanan (dipakai POST dan PUT) ----------
function bacaPermohonan(body) {
  const kodeNegara = teks(body.kodeNegara).toUpperCase();
  if (!/^[A-Z]{2,3}$/.test(kodeNegara)) throw new HttpError(400, "Pilih negara tujuan dari daftar negara.");
  const jenisProduk = (Array.isArray(body.jenisProduk) ? body.jenisProduk : []).filter((p) => JENIS_PRODUK_OPTIONS.includes(p));
  const upiId = teks(body.upiId);
  if (upiId && !/^\d{1,15}$/.test(upiId)) throw new HttpError(400, "ID UPI harus berupa angka.");

  const data = {
    KODE_UPT: teks(body.kodeUpt) || null,
    NOREG_NEG: kodeNegara,
    NOREG_TUJUAN: teks(body.negaraTujuan) || namaNegara(kodeNegara),
    NOREG_UPI_ID: upiId ? Number(upiId) : null,
    NOREG_UPI_NAMA: teks(body.namaUPI),
    NOREG_UPI_PEMILIK: teks(body.pemilikPenanggungJawab),
    NOREG_UPI_ALAMAT: teks(body.alamat),
    NOREG_UPI_PROP: teks(body.provinsi) || null,
    NOREG_UPI_KOTA: teks(body.kotaKabupaten) || null,
    NOREG_UPI_TELP: teks(body.telp),
    NOREG_UPI_FAX: teks(body.fax) || "-",
    NOREG_UPI_EMAIL: teks(body.email),
    NOREG_PRODUCT: jenisProduk.map((p) => `${p}#`).join(""),
  };
  if (!data.NOREG_UPI_NAMA || !data.NOREG_UPI_ALAMAT || !data.NOREG_UPI_EMAIL) throw new HttpError(400, "Nama UPI, Alamat, dan Email wajib diisi.");
  if (!jenisProduk.length) throw new HttpError(400, "Pilih minimal satu jenis produk.");
  cekPanjang(TNoreg, data, LABEL_NOREG);
  return data;
}

function bacaDokumen(body, kodeNegara, dokumenLama) {
  const lama = new Map(dokumenLama.map((d) => [Number(d.NOREG_DOC_ID), d]));
  const kodeWajib = [...DOKUMEN_WAJIB, ...(NEGARA_KHUSUS[kodeNegara]?.dokumen || [])];
  const hasil = (Array.isArray(body.dokumen) ? body.dokumen : [])
    .filter((d) => kodeWajib.includes(d.kode))
    .map((d) => {
      const asal = d.id ? lama.get(Number(d.id)) : null;
      if (d.id && !asal) throw new HttpError(400, "Dokumen yang diubah tidak termasuk permohonan ini.");
      // Berkas lama boleh dipertahankan; berkas baru harus sudah ada di file server.
      const tetap = asal && d.namaFile === asal.NOREG_DOC_FILE;
      if (!tetap && !berkasValid(d.namaFile)) throw new HttpError(400, `Berkas "${DOKUMEN_MASTER[d.kode]}" belum diunggah.`);
      const data = { NOREG_DOC_CODE: d.kode, NOREG_DOC_FILE: d.namaFile };
      if (d.kode === DOK_HACCP) {
        if (!teks(d.nomor) || !isTanggal(d.tanggalTerbit) || !isTanggal(d.masaBerlaku) || !/^[ABC]$/.test(d.grade || "") || !teks(d.jenisProdukHaccp)) {
          throw new HttpError(400, "Lengkapi Nomor, Tanggal, Masa Berlaku, Grade, dan Jenis Produk pada setiap Sertifikat HACCP.");
        }
        if (d.masaBerlaku < d.tanggalTerbit) throw new HttpError(400, "Masa berlaku HACCP tidak boleh sebelum tanggal terbit.");
        Object.assign(data, {
          NOREG_DOC_NO: teks(d.nomor),
          NOREG_DOC_DATE: new Date(`${d.tanggalTerbit}T00:00:00+07:00`),
          NOREG_DOC_EXPIRY: new Date(`${d.masaBerlaku}T00:00:00+07:00`),
          NOREG_DOC_GRADE: d.grade,
          NOREG_DOC_PRODUCT: teks(d.jenisProdukHaccp),
        });
      }
      cekPanjang(TNoregDoc, data, { NOREG_DOC_NO: "Nomor HACCP", NOREG_DOC_PRODUCT: "Jenis produk HACCP" });
      return { asal, data };
    });
  const kurang = kodeWajib.filter((k) => !hasil.some((h) => h.data.NOREG_DOC_CODE === k));
  if (kurang.length) throw new HttpError(400, `Dokumen belum lengkap: ${kurang.map((k) => DOKUMEN_MASTER[k]).join(", ")}.`);
  return hasil;
}

function bacaAppendix(body, kodeNegara, dokumen) {
  if (!butuhAppendix(kodeNegara)) return null;
  const a = body.appendix3 || {};
  const data = {};
  for (const [k, kol] of Object.entries(KOLOM_APPENDIX)) data[kol] = teks(a[k]);
  if (!data.APX_PRODUCT) throw new HttpError(400, `Negara ${namaNegara(kodeNegara)} mensyaratkan Appendix: kolom Products wajib diisi.`);
  // Sesuai formulir PPTX, nomor HACCP pada Appendix mengikuti sertifikat HACCP.
  data.APX_HACCP_NO = dokumen
    .filter((d) => d.data.NOREG_DOC_CODE === DOK_HACCP)
    .map((d) => `${d.data.NOREG_DOC_NO} (${d.data.NOREG_DOC_PRODUCT})`)
    .join("; ");
  cekPanjang(TNoregAppendix, data, Object.fromEntries(Object.entries(KOLOM_APPENDIX).map(([k, kol]) => [kol, `Appendix (${k})`])));
  return data;
}

async function simpanLampiran(noregId, dokumen, dokumenLama, appendix, userId, transaction) {
  const jejak = { USER_UPDATE: userId, LAST_UPDATE: new Date() };
  const dipakai = new Set(dokumen.filter((d) => d.asal).map((d) => Number(d.asal.NOREG_DOC_ID)));
  for (const d of dokumenLama) if (!dipakai.has(Number(d.NOREG_DOC_ID))) await d.destroy({ transaction });
  for (const { asal, data } of dokumen) {
    if (asal) await asal.update({ ...data, ...jejak }, { transaction });
    else await TNoregDoc.create({ NOREG_ID: noregId, ...data, ...jejak }, { transaction });
  }
  if (appendix) {
    const ada = await TNoregAppendix.findOne({ where: { NOREG_ID: noregId }, order: [["APX_ID", "DESC"]], transaction });
    if (ada) await ada.update({ ...appendix, LAST_UPDATE: new Date() }, { transaction });
    else await TNoregAppendix.create({ NOREG_ID: noregId, ...appendix, USER_CREATE: userId, LAST_UPDATE: new Date() }, { transaction });
  }
}

const catat = (noregId, req, peran, aksi, catatan, transaction) =>
  TNoregLog.create(
    { NOREG_ID: noregId, AKTOR: req.pengguna.nama ? `${peran} (${req.pengguna.nama})` : peran, AKSI: aksi, CATATAN: teks(catatan) || null, USER_ID: req.pengguna.id, TANGGAL: new Date() },
    { transaction }
  );

// ---------- POST /api/permohonan ----------
router.post(
  "/",
  wrap(async (req, res) => {
    const data = bacaPermohonan(req.body);
    const dokumen = bacaDokumen(req.body, data.NOREG_NEG, []);
    const appendix = bacaAppendix(req.body, data.NOREG_NEG, dokumen);
    // Pemilik permohonan mengikuti akun yang login, bukan isian formulir.
    const kodeTrader = req.pengguna.pelaku ? req.pengguna.traders[0] : Number(req.body.kodeTrader) || null;
    if (kodeTrader && !(await traderAda(kodeTrader))) throw new HttpError(400, "Kode trader pada akun tidak ditemukan di m_trader.");

    const noregNo = await sequelize.transaction(async (transaction) => {
      // Format nomor mengikuti data yang ada: REG-YYYYMMDD + 4 digit urut harian.
      // FOR UPDATE membuat dua pengajuan bersamaan antre, sehingga nomor tidak kembar.
      const awalan = `REG-${fmtDate(new Date()).replaceAll("-", "")}`;
      const [akhir] = await sequelize.query("SELECT NOREG_NO FROM t_noreg WHERE NOREG_NO LIKE :a ORDER BY NOREG_NO DESC LIMIT 1 FOR UPDATE", {
        replacements: { a: `${awalan}%` },
        type: QueryTypes.SELECT,
        transaction,
      });
      const urut = akhir ? Number(akhir.NOREG_NO.slice(awalan.length)) + 1 : 1;
      const NOREG_NO = `${awalan}${String(urut).padStart(4, "0")}`;
      const now = new Date();
      const r = await TNoreg.create(
        { ...data, NOREG_NO, NOREG_TGL: now, KODE_TRADER: kodeTrader, NOREG_STATUS: NR.TERKIRIM, USER_CREATE: req.pengguna.id, DATE_CREATE: now },
        { transaction }
      );
      await simpanLampiran(r.NOREG_ID, dokumen, [], appendix, req.pengguna.id, transaction);
      await catat(r.NOREG_ID, req, "UPI / Pelaku Usaha", "Mengajukan permohonan dan mengunggah dokumen", "", transaction);
      return NOREG_NO;
    });
    res.status(201).json(await ambilDetail(noregNo));
  })
);

// ---------- PUT /api/permohonan/:id — lengkapi draft / perbaiki lalu ajukan ulang ----------
router.put(
  "/:id",
  wrap(async (req, res) => {
    const data = bacaPermohonan(req.body);
    await sequelize.transaction(async (transaction) => {
      const r = await TNoreg.findOne({ where: { NOREG_NO: req.params.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (!r) throw new HttpError(404, "Permohonan tidak ditemukan");
      if (![NR.DRAFT, NR.DITOLAK].includes(r.NOREG_STATUS)) throw new HttpError(409, "Hanya permohonan draft atau yang dikembalikan yang dapat diubah.");
      const dokumenLama = await TNoregDoc.findAll({ where: { NOREG_ID: r.NOREG_ID }, transaction });
      const dokumen = bacaDokumen(req.body, data.NOREG_NEG, dokumenLama);
      const appendix = bacaAppendix(req.body, data.NOREG_NEG, dokumen);
      await r.update({ ...data, NOREG_STATUS: NR.TERKIRIM, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() }, { transaction });
      await simpanLampiran(r.NOREG_ID, dokumen, dokumenLama, appendix, req.pengguna.id, transaction);
      await catat(r.NOREG_ID, req, "UPI / Pelaku Usaha", "Melengkapi data dan mengajukan ulang permohonan", "", transaction);
    });
    res.json(await ambilDetail(req.params.id));
  })
);

// ---------- POST /api/permohonan/:id/transisi ----------
// Hanya aksi per-permohonan. Tahap 3-7 diproses per SURAT dan tahap 9 per NODIN
// (lihat routes/surat.js), karena satu surat memuat banyak permohonan.
router.post(
  "/:id/transisi",
  wrap(async (req, res) => {
    const { action, catatan = "", extra = {} } = req.body || {};
    if (req.pengguna.pelaku && action !== "batalkan") throw new HttpError(403, "Aksi ini hanya untuk petugas.");
    await sequelize.transaction(async (transaction) => {
      const r = await TNoreg.findOne({ where: { NOREG_NO: req.params.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (!r) throw new HttpError(404, "Permohonan tidak ditemukan");
      const baris = await ambilBaris(req.params.id, transaction);
      const stage = Number(baris.STAGE);
      const ubah = (p) => r.update({ ...p, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() }, { transaction });

      const kembalikan = (stage === 2 && action === "tidak_sesuai") || (stage === 3 && action === "kembalikan");
      if (kembalikan) {
        if (!teks(catatan)) throw new HttpError(400, "Isi catatan alasan agar UPI tahu apa yang harus diperbaiki.");
        if (teks(catatan).length > 500) throw new HttpError(400, "Catatan maksimal 500 karakter.");
        if (baris.SURAT_ID) throw new HttpError(409, "Permohonan sudah masuk konsep surat. Keluarkan dahulu dari konsep surat tersebut.");
        await ubah({ NOREG_STATUS: NR.DITOLAK, NOREG_NOTE: teks(catatan) });
        await catat(r.NOREG_ID, req, "Verifikator", "Verifikasi: Tidak Sesuai (dikembalikan)", catatan, transaction);
      } else if (stage === 2 && action === "sesuai") {
        if (butuhAppendix(r.NOREG_NEG)) {
          const apx = await TNoregAppendix.findOne({ where: { NOREG_ID: r.NOREG_ID }, order: [["APX_ID", "DESC"]], transaction });
          if (!teks(apx?.APX_PRODUCT)) throw new HttpError(409, "Negara tujuan mensyaratkan Appendix, tetapi belum diisi. Kembalikan ke UPI untuk dilengkapi.");
        }
        await ubah({ NOREG_STATUS: NR.DITERIMA });
        await catat(r.NOREG_ID, req, "Verifikator", "Verifikasi: Sesuai", catatan, transaction);
      } else if (action === "batalkan" && stage >= 1 && stage <= 10) {
        // Boleh selama tidak sedang berada dalam surat yang belum terkirim atau nodin,
        // supaya isi dokumen yang sedang diproses tidak berubah diam-diam.
        if (!teks(catatan)) throw new HttpError(400, "Isi alasan pembatalan.");
        if (teks(catatan).length > 500) throw new HttpError(400, "Alasan maksimal 500 karakter.");
        if (baris.NODIN_ID) throw new HttpError(409, "Permohonan sudah masuk nota dinas. Keluarkan dahulu dari nota dinas tersebut.");
        if (baris.SURAT_ID && r.NOREG_STATUS !== NR.MENUNGGU_NEGARA) throw new HttpError(409, "Permohonan sudah masuk surat yang belum dikirim. Keluarkan dahulu dari surat tersebut.");
        await ubah({ NOREG_STATUS: NR.DIBATALKAN, NOREG_NOTE: teks(catatan) });
        await catat(r.NOREG_ID, req, req.pengguna.pelaku ? "UPI / Pelaku Usaha" : "Verifikator", "Permohonan dibatalkan", catatan, transaction);
      } else if (stage === 10 && action === "lanjut") {
        const p = {
          NOREG_STATUS: NR.TERBIT,
          NOREG_REF_NO: teks(extra.noSertifikat),
          NOREG_SERT_TGL: new Date(),
          NOREG_TTD_NAMA: teks(extra.ttdNama) || null,
          NOREG_TTD_JABATAN: teks(extra.ttdJabatan) || null,
          NOREG_TTD_JABATAN_EN: teks(extra.ttdJabatanEn) || null,
          NOREG_TTD_TEMPAT: teks(extra.ttdTempat) || null,
        };
        if (!p.NOREG_REF_NO) throw new HttpError(400, "Nomor sertifikat wajib diisi.");
        if (extra.masaBerlakuSertifikat) {
          if (!isTanggal(extra.masaBerlakuSertifikat)) throw new HttpError(400, "Masa berlaku sertifikat tidak valid.");
          p.NOREG_SERT_BERLAKU = new Date(`${extra.masaBerlakuSertifikat}T00:00:00+07:00`);
        }
        cekPanjang(TNoreg, p, LABEL_NOREG);
        await ubah(p);
        await catat(r.NOREG_ID, req, "Kepala BPPMHKP", "Sertifikat Pengesahan Nomor Registrasi UPI diterbitkan", `No. Sertifikat: ${p.NOREG_REF_NO}`, transaction);
      } else {
        const lewat = stage >= 3 && stage <= 8 ? " Tahap ini diproses melalui menu Konsep Surat." : stage === 9 ? " Tahap ini diproses melalui menu Nota Dinas." : "";
        throw new HttpError(409, `Aksi tidak berlaku pada tahap ini.${lewat}`);
      }
    });
    res.json(await ambilDetail(req.params.id));
  })
);

module.exports = { router, produkList };
