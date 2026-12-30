require("dotenv").config();
const { sequelize, MTabel } = require("../models");
const { STATUS_TAMBAHAN } = require("../workflow/stages");

// Membuat tabel yang BELUM ADA saja. Sengaja tanpa { alter: true }: tabel
// ppkonline berisi data nyata, jadi tabel yang sudah ada tidak disentuh.
// Pada ppkonline yang dibuat: t_noreg_log, t_noreg_surat, t_noreg_surat_det.
// Selain itu menambahkan kode status NR09 dan NR10 ke m_tabel bila belum ada.
// Jalankan: npm run db:sync
(async () => {
  try {
    const ada = (await sequelize.getQueryInterface().showAllTables()).map((t) => String(t.tableName || t).toLowerCase());
    const dibuat = [];
    for (const model of Object.values(sequelize.models)) {
      const nama = model.getTableName();
      if (ada.includes(nama)) continue;
      await model.sync();
      dibuat.push(nama);
    }
    console.log(`✅ ${process.env.DB_NAME}: ${dibuat.length ? "tabel dibuat: " + dibuat.join(", ") : "semua tabel sudah ada"}`);
    for (const [KODE, URAIAN] of Object.entries(STATUS_TAMBAHAN)) {
      const [baris, baru] = await MTabel.findOrCreate({ where: { JENIS: "044", KODE }, defaults: { URAIAN, KETERANGAN: "STATUS_NOREG" } });
      if (baru) console.log(`✅ m_tabel: status ${KODE} ${URAIAN} ditambahkan`);
      else if (baris.URAIAN !== URAIAN) console.warn(`⚠ m_tabel: ${KODE} sudah dipakai untuk "${baris.URAIAN}", bukan "${URAIAN}". Periksa sebelum menjalankan aplikasi.`);
    }
    process.exit(0);
  } catch (err) {
    console.error("❌ Gagal sinkronisasi database:", err.message);
    process.exit(1);
  }
})();
