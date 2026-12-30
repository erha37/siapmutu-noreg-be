const express = require("express");
const { QueryTypes } = require("sequelize");
const { sequelize, TNoreg, TNoregAppendix, TNoregDoc, TNoregLog, TNoregSurat, TNoregSuratDet } = require("../models");
const { NR, STAGE_SQL, FROM_SQL, DOK_HACCP, butuhAppendix, namaNegara, deriveStatusLabel } = require("../workflow/stages");
const { HttpError, wrap, fmtDate, isTanggal, cekPanjang, teks } = require("../util");
const { produkList } = require("./permohonan");
const { pdfSurat, pdfNodin } = require("../pdf/dokumen");

const router = express.Router();

// Tahap permohonan yang boleh dipilih untuk tiap jenis dokumen.
const TAHAP_KANDIDAT = { SURAT: 3, NODIN: 9 };
const STATUS_UBAH = ["DRAFT", "REVISI"];
const LABEL = { SURAT: "surat permohonan", NODIN: "nota dinas" };

function bacaJenis(v) {
  if (!TAHAP_KANDIDAT[v]) throw new HttpError(400, "Jenis harus SURAT atau NODIN");
  return v;
}
function bacaId(v) {
  if (!/^\d+$/.test(v)) throw new HttpError(404, "Surat tidak ditemukan");
  return Number(v);
}

function template(jenis, kode, nama) {
  if (jenis === "SURAT") {
    const en = namaNegara(kode, "en");
    return {
      perihal: `Application for Registration of Fish Processing Establishments for Export to ${en}`,
      lampiran: "-",
      kepada: `The Competent Authority for Fishery Products Safety\n${en}`,
      dari: "",
      pembuka:
        "Dear Sir/Madam,\n" +
        `The Ministry of Marine Affairs and Fisheries of the Republic of Indonesia, as the competent authority for the quality and safety of fishery products, respectfully submits the following fish processing establishments for registration to export fishery products to ${en}. The establishments have been verified and found to comply with the applicable requirements:`,
      penutup:
        "We would highly appreciate your favourable consideration and look forward to receiving the registration numbers of the above establishments.\n" +
        "Thank you for your kind attention and cooperation.",
      ttdJabatan: "Director for Quality Management",
      ttdTempat: "Jakarta",
    };
  }
  return {
    perihal: `Permohonan Penerbitan Sertifikat Pengesahan Nomor Registrasi UPI Tujuan ${nama}`,
    lampiran: "-",
    kepada: "Kepala Badan Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan",
    dari: "Kepala Pusat Manajemen Mutu",
    pembuka: `Bersama ini kami sampaikan bahwa otoritas kompeten ${nama} telah menyetujui nomor registrasi Unit Pengolahan Ikan (UPI) sebagai berikut:`,
    penutup:
      "Sehubungan dengan hal tersebut, mohon perkenan Bapak/Ibu untuk menerbitkan Sertifikat Pengesahan Nomor Registrasi UPI dimaksud.\n" +
      "Demikian disampaikan, atas perhatian dan perkenannya kami ucapkan terima kasih.",
    ttdJabatan: "Kepala Pusat Manajemen Mutu",
    ttdTempat: "Jakarta",
  };
}

const SELECT_ITEM = `SELECT t.NOREG_ID, t.NOREG_NO, t.NOREG_NEG, t.NOREG_TUJUAN, t.NOREG_TGL, t.NOREG_UPI_NAMA, t.NOREG_UPI_ALAMAT,
  t.NOREG_PRODUCT, t.NOREG_SERT_NO, t.NOREG_SURAT_NO, t.NOREG_STATUS, t.NOREG_NOTE, ds.SURAT_ID AS ID_SURAT, dn.SURAT_ID AS ID_NODIN, ${STAGE_SQL} AS STAGE,
  EXISTS (SELECT 1 FROM t_noreg_appendix a WHERE a.NOREG_ID = t.NOREG_ID AND COALESCE(a.APX_PRODUCT, '') <> '') AS ADA_APPENDIX`;

function toItem(r) {
  return {
    noregId: Number(r.NOREG_ID),
    id: r.NOREG_NO,
    namaUPI: r.NOREG_UPI_NAMA,
    alamat: r.NOREG_UPI_ALAMAT,
    jenisProduk: produkList(r.NOREG_PRODUCT),
    tglPengajuan: fmtDate(r.NOREG_TGL),
    noRegNegaraTujuan: r.NOREG_SERT_NO || "",
    noSuratPermohonan: r.NOREG_SURAT_NO || "",
    stage: Number(r.STAGE),
    status: deriveStatusLabel(r.NOREG_STATUS),
    alasanBerhenti: Number(r.STAGE) === 0 ? r.NOREG_NOTE || "" : "",
    // false = negara mensyaratkan appendix tetapi belum diisi.
    appendixLengkap: !butuhAppendix(r.NOREG_NEG) || !!Number(r.ADA_APPENDIX),
  };
}

function toSurat(s, jumlah) {
  return {
    id: Number(s.SURAT_ID),
    jenis: s.JENIS,
    kodeNegara: s.NEGARA_KODE,
    negara: s.NEGARA_NAMA,
    nomor: s.NOMOR || "",
    tanggal: s.TANGGAL || "",
    lampiran: s.LAMPIRAN || "",
    perihal: s.PERIHAL || "",
    kepada: s.KEPADA || "",
    dari: s.DARI || "",
    pembuka: s.PEMBUKA || "",
    penutup: s.PENUTUP || "",
    ttdNama: s.TTD_NAMA || "",
    ttdJabatan: s.TTD_JABATAN || "",
    ttdTempat: s.TTD_TEMPAT || "",
    status: s.STATUS,
    catatan: s.CATATAN || "",
    noBalasan: s.NO_BALASAN || "",
    tglBalasan: s.TGL_BALASAN || "",
    bisaDiubah: STATUS_UBAH.includes(s.STATUS),
    jumlah,
  };
}

const itemSurat = (s, transaction) =>
  sequelize.query(`${SELECT_ITEM} ${FROM_SQL} WHERE ${s.JENIS === "SURAT" ? "ds" : "dn"}.SURAT_ID = :id ORDER BY t.NOREG_UPI_NAMA, t.NOREG_ID`, {
    replacements: { id: s.SURAT_ID },
    type: QueryTypes.SELECT,
    transaction,
  });

async function detail(id) {
  const s = await TNoregSurat.findByPk(id);
  if (!s) throw new HttpError(404, "Surat tidak ditemukan");
  const items = (await itemSurat(s)).map(toItem);
  return { ...toSurat(s, items.length), items };
}

// ---------- GET /api/surat/template?jenis=&negara= ----------
router.get(
  "/template",
  wrap(async (req, res) => {
    const kode = teks(req.query.negara);
    res.json(template(bacaJenis(req.query.jenis), kode, namaNegara(kode)));
  })
);

// ---------- GET /api/surat/kandidat?jenis=[&negara=] ----------
// Tanpa negara: ringkasan jumlah per negara. Dengan negara: daftar permohonannya.
router.get(
  "/kandidat",
  wrap(async (req, res) => {
    const jenis = bacaJenis(req.query.jenis);
    const bebas = `${jenis === "SURAT" ? "ds" : "dn"}.SURAT_ID IS NULL AND ${STAGE_SQL} = :tahap`;
    const replacements = { tahap: TAHAP_KANDIDAT[jenis], negara: teks(req.query.negara) };
    if (!replacements.negara) {
      const rows = await sequelize.query(
        `SELECT t.NOREG_NEG AS kode, COUNT(*) AS jumlah ${FROM_SQL} WHERE ${bebas} AND COALESCE(t.NOREG_NEG, '') <> '' GROUP BY t.NOREG_NEG ORDER BY jumlah DESC`,
        { replacements, type: QueryTypes.SELECT }
      );
      return res.json(rows.map((r) => ({ kode: r.kode, nama: namaNegara(r.kode), jumlah: Number(r.jumlah) })));
    }
    const rows = await sequelize.query(`${SELECT_ITEM} ${FROM_SQL} WHERE ${bebas} AND t.NOREG_NEG = :negara ORDER BY t.NOREG_ID DESC`, {
      replacements,
      type: QueryTypes.SELECT,
    });
    res.json(rows.map(toItem));
  })
);

// ---------- GET /api/surat?jenis=&status=A,B ----------
router.get(
  "/",
  wrap(async (req, res) => {
    const where = { JENIS: bacaJenis(req.query.jenis) };
    if (req.query.status) where.STATUS = String(req.query.status).split(",");
    const rows = await TNoregSurat.findAll({ where, order: [["SURAT_ID", "DESC"]] });
    const jumlah = await TNoregSuratDet.count({ where: { JENIS: where.JENIS }, group: ["SURAT_ID"] });
    const peta = new Map(jumlah.map((j) => [Number(j.SURAT_ID), j.count]));
    res.json(rows.map((s) => toSurat(s, peta.get(Number(s.SURAT_ID)) || 0)));
  })
);

router.get("/:id", wrap(async (req, res) => res.json(await detail(bacaId(req.params.id)))));

// ---------- GET /api/surat/:id/pdf ----------
router.get(
  "/:id/pdf",
  wrap(async (req, res) => {
    const s = await TNoregSurat.findByPk(bacaId(req.params.id));
    if (!s) throw new HttpError(404, "Surat tidak ditemukan");
    const items = (await itemSurat(s)).map(toItem);
    if (s.JENIS === "NODIN") return pdfNodin(res, s, items);

    const where = { NOREG_ID: items.map((i) => i.noregId) };
    const haccp = await TNoregDoc.findAll({ where: { ...where, NOREG_DOC_CODE: DOK_HACCP }, order: [["NOREG_DOC_ID", "ASC"]] });
    const apx = butuhAppendix(s.NEGARA_KODE) ? await TNoregAppendix.findAll({ where, order: [["APX_ID", "ASC"]] }) : [];
    const petaApx = new Map(apx.map((a) => [Number(a.NOREG_ID), a.get({ plain: true })]));
    for (const it of items) {
      it.haccp = haccp.filter((d) => Number(d.NOREG_ID) === it.noregId && d.NOREG_DOC_NO).map((d) => ({ nomor: d.NOREG_DOC_NO, grade: d.NOREG_DOC_GRADE }));
      it.appendix = petaApx.get(it.noregId);
    }
    pdfSurat(res, s, items);
  })
);

// ---------- Simpan konsep (buat & ubah) ----------
function bacaIsi(body, jenis, kode) {
  const t = template(jenis, kode, teks(body.negara) || namaNegara(kode));
  if (body.tanggal && !isTanggal(body.tanggal)) throw new HttpError(400, "Tanggal surat tidak valid.");
  const data = {
    NEGARA_NAMA: teks(body.negara) || namaNegara(kode),
    NOMOR: teks(body.nomor) || null,
    TANGGAL: body.tanggal || null,
    LAMPIRAN: teks(body.lampiran) || t.lampiran,
    PERIHAL: teks(body.perihal) || t.perihal,
    KEPADA: teks(body.kepada) || t.kepada,
    DARI: teks(body.dari) || t.dari || null,
    PEMBUKA: teks(body.pembuka) || t.pembuka,
    PENUTUP: teks(body.penutup) || t.penutup,
    TTD_NAMA: teks(body.ttdNama) || null,
    TTD_JABATAN: teks(body.ttdJabatan) || t.ttdJabatan,
    TTD_TEMPAT: teks(body.ttdTempat) || t.ttdTempat,
  };
  cekPanjang(TNoregSurat, data, { NOMOR: "Nomor", PERIHAL: "Perihal", LAMPIRAN: "Lampiran", DARI: "Dari", TTD_NAMA: "Nama penandatangan" });
  return data;
}

// Memastikan semua permohonan satu negara, berada di tahap yang tepat, dan belum
// dipakai surat lain. Baris t_noreg dikunci sampai transaksi selesai.
async function periksaPermohonan(noregIds, jenis, kode, suratId, transaction) {
  const ids = [...new Set((Array.isArray(noregIds) ? noregIds : []).map(Number))];
  if (!ids.length || !ids.every((i) => Number.isSafeInteger(i) && i > 0)) throw new HttpError(400, "Pilih minimal satu permohonan.");
  await TNoreg.findAll({ attributes: ["NOREG_ID"], where: { NOREG_ID: ids }, transaction, lock: transaction.LOCK.UPDATE });
  const rows = await sequelize.query(`${SELECT_ITEM} ${FROM_SQL} WHERE t.NOREG_ID IN (:ids)`, { replacements: { ids }, type: QueryTypes.SELECT, transaction });
  if (rows.length !== ids.length) throw new HttpError(400, "Ada permohonan yang tidak ditemukan.");
  for (const r of rows) {
    if (r.NOREG_NEG !== kode) throw new HttpError(400, `Satu ${LABEL[jenis]} hanya untuk satu negara: ${r.NOREG_NO} bertujuan ${namaNegara(r.NOREG_NEG)}.`);
    const dipakai = jenis === "SURAT" ? r.ID_SURAT : r.ID_NODIN;
    if (dipakai && Number(dipakai) !== suratId) throw new HttpError(409, `${r.NOREG_NO} sudah termasuk ${LABEL[jenis]} lain.`);
    if (Number(r.STAGE) !== TAHAP_KANDIDAT[jenis]) throw new HttpError(409, `${r.NOREG_NO} belum/tidak lagi berada pada tahap ${LABEL[jenis]}.`);
    if (!toItem(r).appendixLengkap) throw new HttpError(409, `${r.NOREG_NO} belum mengisi Appendix yang disyaratkan negara tujuan.`);
  }
  return ids;
}

const catat = (noregIds, req, peran, aksi, catatan, transaction) =>
  TNoregLog.bulkCreate(
    noregIds.map((NOREG_ID) => ({
      NOREG_ID,
      AKTOR: req.pengguna.nama ? `${peran} (${req.pengguna.nama})` : peran,
      AKSI: aksi,
      CATATAN: teks(catatan) || null,
      USER_ID: req.pengguna.id,
      TANGGAL: new Date(),
    })),
    { transaction }
  );

const OPERATOR = "Operator / Verifikator";

// ---------- POST /api/surat ----------
router.post(
  "/",
  wrap(async (req, res) => {
    const jenis = bacaJenis(req.body.jenis);
    const kode = teks(req.body.kodeNegara);
    if (!kode) throw new HttpError(400, "Pilih negara tujuan.");
    const data = bacaIsi(req.body, jenis, kode);
    const id = await sequelize.transaction(async (transaction) => {
      const ids = await periksaPermohonan(req.body.noregIds, jenis, kode, null, transaction);
      const s = await TNoregSurat.create(
        { ...data, JENIS: jenis, NEGARA_KODE: kode, STATUS: "DRAFT", USER_CREATE: req.pengguna.id, DATE_CREATE: new Date() },
        { transaction }
      );
      await TNoregSuratDet.bulkCreate(ids.map((NOREG_ID) => ({ SURAT_ID: s.SURAT_ID, JENIS: jenis, NOREG_ID })), { transaction });
      await catat(ids, req, OPERATOR, `Dimasukkan ke konsep ${LABEL[jenis]}`, `${ids.length} permohonan dalam satu dokumen`, transaction);
      return Number(s.SURAT_ID);
    });
    res.status(201).json(await detail(id));
  })
);

async function kunciSurat(id, transaction) {
  const s = await TNoregSurat.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!s) throw new HttpError(404, "Surat tidak ditemukan");
  const det = await TNoregSuratDet.findAll({ where: { SURAT_ID: id }, transaction });
  return { s, ids: det.map((d) => Number(d.NOREG_ID)) };
}

// ---------- PUT /api/surat/:id ----------
router.put(
  "/:id",
  wrap(async (req, res) => {
    const id = bacaId(req.params.id);
    await sequelize.transaction(async (transaction) => {
      const { s, ids: lama } = await kunciSurat(id, transaction);
      if (!STATUS_UBAH.includes(s.STATUS)) throw new HttpError(409, "Konsep yang sudah diajukan tidak dapat diubah.");
      const data = bacaIsi({ ...req.body, negara: s.NEGARA_NAMA }, s.JENIS, s.NEGARA_KODE);
      const ids = await periksaPermohonan(req.body.noregIds, s.JENIS, s.NEGARA_KODE, id, transaction);
      const keluar = lama.filter((i) => !ids.includes(i));
      const masuk = ids.filter((i) => !lama.includes(i));
      if (keluar.length) {
        await TNoregSuratDet.destroy({ where: { SURAT_ID: id, NOREG_ID: keluar }, transaction });
        await catat(keluar, req, OPERATOR, `Dikeluarkan dari konsep ${LABEL[s.JENIS]}`, "", transaction);
      }
      if (masuk.length) {
        await TNoregSuratDet.bulkCreate(masuk.map((NOREG_ID) => ({ SURAT_ID: id, JENIS: s.JENIS, NOREG_ID })), { transaction });
        await catat(masuk, req, OPERATOR, `Dimasukkan ke konsep ${LABEL[s.JENIS]}`, "", transaction);
      }
      await s.update({ ...data, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() }, { transaction });
    });
    res.json(await detail(id));
  })
);

// ---------- DELETE /api/surat/:id — batalkan konsep, permohonan kembali bisa dipilih ----------
router.delete(
  "/:id",
  wrap(async (req, res) => {
    const id = bacaId(req.params.id);
    await sequelize.transaction(async (transaction) => {
      const { s, ids } = await kunciSurat(id, transaction);
      if (!STATUS_UBAH.includes(s.STATUS)) throw new HttpError(409, "Konsep yang sudah diajukan tidak dapat dihapus.");
      await TNoregSuratDet.destroy({ where: { SURAT_ID: id }, transaction });
      await s.destroy({ transaction });
      await catat(ids, req, OPERATOR, `Konsep ${LABEL[s.JENIS]} dibatalkan`, "", transaction);
    });
    res.json({ ok: true });
  })
);

// ---------- POST /api/surat/:id/aksi ----------
const AKSI = {
  SURAT: {
    ajukan: { dari: STATUS_UBAH, ke: "DIAJUKAN", peran: OPERATOR, log: "Konsep surat diajukan untuk rekomendasi" },
    rekomendasi: { dari: ["DIAJUKAN"], ke: "DIREKOMENDASI", peran: "Ketua Tim Kerja", log: "Rekomendasi: Sesuai" },
    tolak: { dari: ["DIAJUKAN"], ke: "REVISI", peran: "Ketua Tim Kerja", log: "Rekomendasi: Tidak Sesuai (revisi konsep surat)", wajibCatatan: true },
    setujui: { dari: ["DIREKOMENDASI"], ke: "DISETUJUI", peran: "Kepala Pusat", log: "Persetujuan surat permohonan diberikan" },
    tolak_persetujuan: { dari: ["DIREKOMENDASI"], ke: "REVISI", peran: "Kepala Pusat", log: "Persetujuan: Ditolak (revisi konsep surat)", wajibCatatan: true },
    kirim: { dari: ["DISETUJUI"], ke: "DIKIRIM", peran: OPERATOR, log: "Surat permohonan dikirim ke negara tujuan", wajibNomor: true },
    balasan: { dari: ["DIKIRIM"], ke: "DIKIRIM", peran: OPERATOR, log: "Balasan negara tujuan diterima" },
  },
  NODIN: {
    kirim: { dari: STATUS_UBAH, ke: "DIKIRIM", peran: OPERATOR, log: "Nota dinas dikirim ke Kepala BPPMHKP", wajibNomor: true },
  },
};

router.post(
  "/:id/aksi",
  wrap(async (req, res) => {
    const id = bacaId(req.params.id);
    const { aksi, catatan = "" } = req.body || {};
    await sequelize.transaction(async (transaction) => {
      const { s, ids } = await kunciSurat(id, transaction);
      const a = Object.hasOwn(AKSI[s.JENIS], aksi) ? AKSI[s.JENIS][aksi] : null;
      if (!a || !a.dari.includes(s.STATUS)) throw new HttpError(409, "Aksi tidak berlaku untuk status surat saat ini. Muat ulang halaman.");
      if (a.wajibCatatan && !teks(catatan)) throw new HttpError(400, "Isi catatan perbaikan untuk konsep surat ini.");
      const patch = { STATUS: a.ke, CATATAN: teks(catatan) || null, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() };
      let info = teks(catatan);

      if (a.wajibNomor) {
        patch.NOMOR = teks(req.body.nomor) || s.NOMOR;
        patch.TANGGAL = req.body.tanggal || s.TANGGAL;
        if (!patch.NOMOR || !isTanggal(patch.TANGGAL)) throw new HttpError(400, "Nomor dan tanggal surat wajib diisi sebelum dikirim.");
        info = `No. ${patch.NOMOR}${info ? ` - ${info}` : ""}`;
      }
      if (aksi === "setujui") {
        if (teks(req.body.ttdNama)) patch.TTD_NAMA = teks(req.body.ttdNama);
        if (teks(req.body.ttdJabatan)) patch.TTD_JABATAN = teks(req.body.ttdJabatan);
      }
      if (aksi === "balasan") {
        if (s.TGL_BALASAN) throw new HttpError(409, "Balasan untuk surat ini sudah dicatat.");
        if (!isTanggal(req.body.tglBalasan)) throw new HttpError(400, "Tanggal balasan wajib diisi.");
        patch.TGL_BALASAN = req.body.tglBalasan;
        patch.NO_BALASAN = teks(req.body.noBalasan) || null;
        info = `${patch.NO_BALASAN ? `No. ${patch.NO_BALASAN}` : ""}${info ? ` ${info}` : ""}`;
      }
      cekPanjang(TNoregSurat, patch, { NOMOR: "Nomor", NO_BALASAN: "Nomor balasan", TTD_NAMA: "Nama penandatangan" });
      await s.update(patch, { transaction });

      if (s.JENIS === "SURAT" && aksi === "kirim") {
        await TNoreg.update(
          {
            NOREG_STATUS: NR.MENUNGGU_NEGARA,
            NOREG_SURAT_NO: patch.NOMOR,
            NOREG_SURAT_TGL: new Date(`${patch.TANGGAL}T00:00:00+07:00`),
            USER_UPDATE: req.pengguna.id,
            LAST_UPDATE: new Date(),
          },
          { where: { NOREG_ID: ids }, transaction }
        );
      }
      await catat(ids, req, a.peran, a.log, info, transaction);
    });
    res.json(await detail(id));
  })
);

// ---------- POST /api/surat/:id/noreg — input No. Reg dari negara tujuan per UPI ----------
router.post(
  "/:id/noreg",
  wrap(async (req, res) => {
    const id = bacaId(req.params.id);
    const isian = (Array.isArray(req.body.items) ? req.body.items : []).map((i) => ({ noregId: Number(i.noregId), nomor: teks(i.nomor) })).filter((i) => i.nomor);
    if (!isian.length) throw new HttpError(400, "Isi minimal satu nomor registrasi.");
    await sequelize.transaction(async (transaction) => {
      const { s } = await kunciSurat(id, transaction);
      if (s.JENIS !== "SURAT" || !s.TGL_BALASAN) throw new HttpError(409, "Catat balasan negara tujuan terlebih dahulu.");
      const tahap = new Map((await itemSurat(s, transaction)).map((r) => [Number(r.NOREG_ID), Number(r.STAGE)]));
      for (const { noregId, nomor } of isian) {
        if (tahap.get(noregId) !== 8) throw new HttpError(409, "Ada permohonan yang nomor registrasinya sudah diinput atau tidak termasuk surat ini. Muat ulang halaman.");
        cekPanjang(TNoreg, { NOREG_SERT_NO: nomor }, { NOREG_SERT_NO: "Nomor registrasi" });
        // Syarat status: permohonan bisa saja dibatalkan pada saat yang sama.
        const [ubah] = await TNoreg.update(
          { NOREG_SERT_NO: nomor, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() },
          { where: { NOREG_ID: noregId, NOREG_STATUS: NR.MENUNGGU_NEGARA }, transaction }
        );
        if (!ubah) throw new HttpError(409, "Ada permohonan yang statusnya baru saja berubah. Muat ulang halaman.");
        await catat([noregId], req, OPERATOR, "Nomor registrasi negara tujuan diinput ke SiapMutu", `No. Reg: ${nomor}`, transaction);
      }
    });
    res.json(await detail(id));
  })
);

// ---------- POST /api/surat/:id/tolak-negara — UPI yang ditolak negara tujuan (NR10) ----------
router.post(
  "/:id/tolak-negara",
  wrap(async (req, res) => {
    const id = bacaId(req.params.id);
    const ids = [...new Set((Array.isArray(req.body.noregIds) ? req.body.noregIds : []).map(Number))];
    const catatan = teks(req.body.catatan);
    if (!ids.length) throw new HttpError(400, "Pilih minimal satu permohonan yang ditolak.");
    if (!catatan) throw new HttpError(400, "Isi alasan penolakan negara tujuan.");
    if (catatan.length > 500) throw new HttpError(400, "Alasan maksimal 500 karakter.");
    await sequelize.transaction(async (transaction) => {
      const { s } = await kunciSurat(id, transaction);
      if (s.JENIS !== "SURAT" || !s.TGL_BALASAN) throw new HttpError(409, "Catat balasan negara tujuan terlebih dahulu.");
      const tahap = new Map((await itemSurat(s, transaction)).map((r) => [Number(r.NOREG_ID), Number(r.STAGE)]));
      if (!ids.every((i) => tahap.get(i) === 8)) throw new HttpError(409, "Ada permohonan yang sudah ditindaklanjuti atau tidak termasuk surat ini. Muat ulang halaman.");
      const [ubah] = await TNoreg.update(
        { NOREG_STATUS: NR.DITOLAK_NEGARA, NOREG_NOTE: catatan, USER_UPDATE: req.pengguna.id, LAST_UPDATE: new Date() },
        { where: { NOREG_ID: ids, NOREG_STATUS: NR.MENUNGGU_NEGARA }, transaction }
      );
      if (ubah !== ids.length) throw new HttpError(409, "Ada permohonan yang statusnya baru saja berubah. Muat ulang halaman.");
      await catat(ids, req, OPERATOR, "Ditolak oleh negara tujuan", catatan, transaction);
    });
    res.json(await detail(id));
  })
);

module.exports = router;
