const path = require("path");
const PDFDocument = require("pdfkit");

const LOGO = path.join(__dirname, "../assets/logo-kkp.png");
const KIRI = 62;
const LEBAR = 595.28 - KIRI * 2;
const BAWAH = 62;

// Kop surat dapat diganti lewat .env tanpa mengubah kode.
const KOP = [
  process.env.KOP_KEMENTERIAN || "KEMENTERIAN KELAUTAN DAN PERIKANAN",
  process.env.KOP_BADAN || "BADAN PENGENDALIAN DAN PENGAWASAN MUTU HASIL KELAUTAN DAN PERIKANAN",
  process.env.KOP_ALAMAT || "Jalan Medan Merdeka Timur Nomor 16, Jakarta 10110",
];

// Font bawaan PDF hanya mendukung Latin-1; karakter lain diganti "?".
const bersih = (s) =>
  String(s ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\n\x20-\x7e\xa0-\xff]/g, "?");

function tanggalPanjang(d, bahasa) {
  if (!d) return "";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString(bahasa === "en" ? "en-GB" : "id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function buat(res, judul) {
  const doc = new PDFDocument({ size: "A4", margins: { top: 46, bottom: BAWAH, left: KIRI, right: KIRI }, bufferPages: true, info: { Title: judul } });
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "no-store" });
  doc.pipe(res);
  return doc;
}

const batasBawah = (doc) => doc.page.height - BAWAH;
function pastikanRuang(doc, tinggi) {
  if (doc.y + tinggi > batasBawah(doc)) doc.addPage();
}

function kop(doc) {
  const y = 40;
  doc.image(LOGO, KIRI, y, { fit: [62, 62] });
  const x = KIRI + 70;
  const w = LEBAR - 70;
  doc.font("Times-Bold").fontSize(13).text(bersih(KOP[0]), x, y + 4, { width: w, align: "center" });
  doc.fontSize(11).text(bersih(KOP[1]), x, doc.y + 1, { width: w, align: "center" });
  doc.font("Times-Roman").fontSize(9).text(bersih(KOP[2]), x, doc.y + 2, { width: w, align: "center" });
  const garis = Math.max(doc.y, y + 62) + 6;
  doc.lineWidth(2).moveTo(KIRI, garis).lineTo(KIRI + LEBAR, garis).stroke();
  doc.lineWidth(0.5).moveTo(KIRI, garis + 3).lineTo(KIRI + LEBAR, garis + 3).stroke();
  doc.x = KIRI;
  doc.y = garis + 16;
}

function barisLabel(doc, label, nilai, lebarLabel = 62) {
  const y = doc.y;
  doc.text(bersih(label), KIRI, y, { width: lebarLabel });
  doc.text(":", KIRI + lebarLabel, y, { width: 8 });
  doc.text(bersih(nilai) || "-", KIRI + lebarLabel + 10, y, { width: LEBAR - lebarLabel - 10 });
  doc.x = KIRI;
  doc.y += 2;
}

function paragraf(doc, isi) {
  doc.font("Times-Roman").fontSize(11);
  for (const p of bersih(isi).split(/\n+/).filter((s) => s.trim())) {
    doc.text(p.trim(), KIRI, doc.y, { width: LEBAR, align: "justify" });
    doc.moveDown(0.6);
  }
}

// Tabel dengan kepala berulang di tiap halaman. kolom: [{ judul, lebar, isi(row, i) }]
function tabel(doc, kolom, rows) {
  const PAD = 4;
  const total = kolom.reduce((a, k) => a + k.lebar, 0);
  const lebar = kolom.map((k) => (k.lebar / total) * LEBAR);
  const gambar = (sel, tebal) => {
    doc.font(tebal ? "Times-Bold" : "Times-Roman").fontSize(9);
    const tinggi = Math.max(...sel.map((s, i) => doc.heightOfString(s || " ", { width: lebar[i] - PAD * 2 }))) + PAD * 2;
    if (doc.y + tinggi > batasBawah(doc)) {
      doc.addPage();
      if (!tebal) kepala();
      doc.font(tebal ? "Times-Bold" : "Times-Roman").fontSize(9);
    }
    const y = doc.y;
    let x = KIRI;
    sel.forEach((s, i) => {
      if (tebal) doc.rect(x, y, lebar[i], tinggi).fill("#e8edf5");
      doc.fillColor("#000").lineWidth(0.5).rect(x, y, lebar[i], tinggi).stroke();
      doc.text(s, x + PAD, y + PAD, { width: lebar[i] - PAD * 2, align: tebal || i === 0 ? "center" : "left" });
      x += lebar[i];
    });
    doc.x = KIRI;
    doc.y = y + tinggi;
  };
  const kepala = () => gambar(kolom.map((k) => k.judul), true);
  kepala();
  rows.forEach((r, i) => gambar(kolom.map((k) => bersih(k.isi(r, i))), false));
  doc.y += 10;
}

function tandaTangan(doc, surat, tempatTanggal) {
  pastikanRuang(doc, 130);
  const w = 230;
  const x = KIRI + LEBAR - w;
  doc.font("Times-Roman").fontSize(11);
  doc.y += 6;
  if (tempatTanggal) doc.text(bersih(tempatTanggal), x, doc.y, { width: w });
  doc.text(`${bersih(surat.TTD_JABATAN) || "................................"},`, x, doc.y, { width: w });
  doc.y += 58;
  doc.font("Times-Bold").text(bersih(surat.TTD_NAMA) || "(................................)", x, doc.y, { width: w });
  doc.x = KIRI;
}

// Nomor halaman & cap "KONSEP" untuk halaman [mulai, akhir).
function finishing(doc, { konsep, akhir }) {
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // cegah pdfkit menambah halaman saat menulis di area bawah
    if (konsep) {
      doc.save();
      doc.rotate(-45, { origin: [297, 421] }).font("Helvetica-Bold").fontSize(96).fillColor("#999").fillOpacity(0.16);
      doc.text("KONSEP", 47, 375, { width: 500, align: "center", lineBreak: false });
      doc.restore();
    }
    if (i < akhir && akhir > 1) {
      doc.font("Times-Roman").fontSize(8).fillColor("#555").fillOpacity(1);
      doc.text(`${i + 1} / ${akhir}`, KIRI, doc.page.height - 38, { width: LEBAR, align: "center", lineBreak: false });
    }
  }
  doc.end();
}

// ---------- Cetakan Appendix 3 (PPTX slide 7) ----------
function isiAppendix(doc, a) {
  doc.font("Helvetica-Bold").fontSize(12).fillColor("#000");
  doc.text("Appendix 3\nSummary on Food Hygiene and Safety Conditions of the\nFood Business Operator", KIRI, 50, { width: LEBAR, align: "center" });
  doc.y += 18;
  const xIsi = KIRI + 205;
  const wIsi = LEBAR - 205;
  const butir = (no, label, nilai, sub) => {
    doc.font("Times-Roman").fontSize(10.5);
    const xl = KIRI + (sub ? 36 : 20);
    const wl = 195 - (sub ? 36 : 20) - 6;
    const teksNilai = bersih(nilai);
    const t = Math.max(doc.heightOfString(label, { width: wl }), teksNilai ? doc.heightOfString(teksNilai, { width: wIsi }) : 0);
    pastikanRuang(doc, Math.min(t, 600));
    const y = doc.y;
    const hal = doc.bufferedPageRange().count;
    doc.text(no, xl - (sub ? 12 : 20), y, { lineBreak: false });
    doc.text(label, xl, y, { width: wl });
    const yLabel = doc.y;
    doc.text(":", KIRI + 193, y, { lineBreak: false });
    if (teksNilai) doc.text(teksNilai, xIsi, y, { width: wIsi });
    else doc.y = y;
    // Bila nilai berlanjut ke halaman berikutnya, posisi label tidak lagi relevan.
    const pindah = doc.bufferedPageRange().count > hal;
    doc.y = (pindah ? doc.y : Math.max(doc.y, yLabel)) + 7;
  };
  butir("1.", "Business Name", a.NAMA);
  butir("2.", "Address", a.ALAMAT);
  butir("3.", "Products", a.APX_PRODUCT);
  butir("4.", "Production conditions (production chain and export)", "");
  butir("\u2022", "Farming and Processing Area", a.APX_FARMING, true);
  butir("\u2022", "Farming, harvesting, preparation and processing methods", a.APX_PROCESS, true);
  butir("\u2022", "Feed handling and control measures applied in farming process", a.APX_FEED, true);
  butir("\u2022", "Packing (labeling), transport and distribution methods", a.APX_PACKING, true);
  butir("5.", "Quality management system applied", "");
  const mutu = [
    ["1. Pre requisite program", null],
    ["    a. SSOP", a.APX_SSOP],
    ["    b. GMP", a.APX_GMP],
    ["2. Determined CCP at the stage of", a.APX_CCP],
    ["3. Traceability is carried out by a tagging system as follow: name/code of supplier/date of RM is receive", a.APX_TAGGING],
    ["4. Pre requisite program was approved by CA with number:", a.APX_REQUISITE_NO],
    ["5. HACCP was approved by CA with number:", a.APX_HACCP_NO],
  ];
  for (const [label, nilai] of mutu) {
    pastikanRuang(doc, 32);
    doc.font("Times-Roman").fontSize(10.5).text(label, KIRI + 36, doc.y, { width: LEBAR - 36 });
    if (nilai !== null) doc.text(bersih(nilai) || "-", KIRI + 56, doc.y + 1, { width: LEBAR - 56 });
    doc.y += 6;
  }
}

function pdfAppendix(res, a) {
  const doc = buat(res, "Appendix 3");
  isiAppendix(doc, a);
  finishing(doc, { konsep: false, akhir: 0 });
}

// ---------- Surat permohonan ke negara tujuan ----------
function pdfSurat(res, surat, items) {
  const doc = buat(res, `Surat ${surat.NOMOR || "(konsep)"}`);
  kop(doc);
  doc.font("Times-Roman").fontSize(11);
  const y = doc.y;
  const tempat = surat.TTD_TEMPAT || "Jakarta";
  doc.text(bersih(`${tempat}, ${tanggalPanjang(surat.TANGGAL, "en") || "...................."}`), KIRI, y, { width: LEBAR, align: "right" });
  doc.y = y + 18;
  barisLabel(doc, "Number", surat.NOMOR || "....................");
  barisLabel(doc, "Attachment", surat.LAMPIRAN);
  barisLabel(doc, "Subject", surat.PERIHAL);
  doc.y += 10;
  doc.text(bersih(surat.KEPADA), KIRI, doc.y, { width: 300 });
  doc.y += 12;
  paragraf(doc, surat.PEMBUKA);
  tabel(
    doc,
    [
      { judul: "No", lebar: 24, isi: (r, i) => i + 1 },
      { judul: "Name of Establishment", lebar: 118, isi: (r) => r.namaUPI },
      { judul: "Address", lebar: 150, isi: (r) => r.alamat },
      { judul: "Products", lebar: 78, isi: (r) => r.jenisProduk.join(", ") },
      { judul: "HACCP Certificate (Grade)", lebar: 112, isi: (r) => r.haccp.map((h) => `${h.nomor}${h.grade ? ` (${h.grade})` : ""}`).join("\n") || "-" },
    ],
    items
  );
  paragraf(doc, surat.PENUTUP);
  tandaTangan(doc, surat);
  const akhir = doc.bufferedPageRange().count;
  for (const it of items) {
    if (!it.appendix) continue;
    doc.addPage();
    isiAppendix(doc, { ...it.appendix, NAMA: it.namaUPI, ALAMAT: it.alamat });
  }
  finishing(doc, { konsep: !["DISETUJUI", "DIKIRIM"].includes(surat.STATUS), akhir });
}

// ---------- Nota dinas ----------
function pdfNodin(res, surat, items) {
  const doc = buat(res, `Nota Dinas ${surat.NOMOR || "(konsep)"}`);
  kop(doc);
  doc.font("Times-Bold").fontSize(13).text("NOTA DINAS", KIRI, doc.y, { width: LEBAR, align: "center" });
  doc.font("Times-Roman").fontSize(11).text(bersih(`NOMOR ${surat.NOMOR || "...................."}`), { width: LEBAR, align: "center" });
  doc.y += 12;
  barisLabel(doc, "Yth.", surat.KEPADA);
  barisLabel(doc, "Dari", surat.DARI);
  barisLabel(doc, "Hal", surat.PERIHAL);
  barisLabel(doc, "Lampiran", surat.LAMPIRAN);
  barisLabel(doc, "Tanggal", tanggalPanjang(surat.TANGGAL, "id") || "....................");
  doc.y += 4;
  doc.lineWidth(0.8).moveTo(KIRI, doc.y).lineTo(KIRI + LEBAR, doc.y).stroke();
  doc.y += 12;
  paragraf(doc, surat.PEMBUKA);
  tabel(
    doc,
    [
      { judul: "No", lebar: 24, isi: (r, i) => i + 1 },
      { judul: "Nama UPI", lebar: 115, isi: (r) => r.namaUPI },
      { judul: "Alamat", lebar: 135, isi: (r) => r.alamat },
      { judul: "Jenis Produk", lebar: 68, isi: (r) => r.jenisProduk.join(", ") },
      { judul: "No. Registrasi Negara Tujuan", lebar: 90, isi: (r) => r.noRegNegaraTujuan || "-" },
      { judul: "No. Surat Permohonan", lebar: 90, isi: (r) => r.noSuratPermohonan || "-" },
    ],
    items
  );
  paragraf(doc, surat.PENUTUP);
  tandaTangan(doc, surat);
  finishing(doc, { konsep: surat.STATUS !== "DIKIRIM", akhir: doc.bufferedPageRange().count });
}

module.exports = { pdfAppendix, pdfSurat, pdfNodin };
