require("dotenv").config();
const { sequelize, TNoreg, TNoregAppendix, TNoregDoc } = require("../models");

// Data contoh untuk database KOSONG (pengembangan). Menolak berjalan bila t_noreg
// sudah berisi data, agar data nyata ppkonline tidak tercampur data contoh.
// Jalankan: npm run db:seed
const UPI = [
  ["PT. Samudera Bahari Nusantara", "Kawasan Pelabuhan Perikanan Nizam Zachman Blok A No. 12, Jakarta Utara"],
  ["PT. Mina Laut Contoh", "Jl. Industri Perikanan No. 8, Surabaya"],
  ["CV. Tuna Contoh Jaya", "Jl. Pelabuhan Benoa No. 21, Denpasar"],
];

(async () => {
  try {
    if ((await TNoreg.count()) > 0) {
      console.log("Dibatalkan: t_noreg sudah berisi data. Data contoh hanya untuk database kosong.");
      process.exit(0);
    }
    await sequelize.transaction(async (transaction) => {
      let urut = 1;
      for (const neg of ["VN", "CN"]) {
        for (const [nama, alamat] of UPI) {
          const r = await TNoreg.create(
            {
              NOREG_NO: `REG-20260101${String(urut).padStart(4, "0")}`,
              NOREG_TGL: new Date(),
              NOREG_NEG: neg,
              NOREG_UPI_NAMA: nama,
              NOREG_UPI_PEMILIK: "Contoh Penanggung Jawab",
              NOREG_UPI_ALAMAT: alamat,
              NOREG_UPI_EMAIL: `contoh${urut}@example.com`,
              NOREG_PRODUCT: "Fresh#Frozen#",
              NOREG_STATUS: "NR02",
              DATE_CREATE: new Date(),
            },
            { transaction }
          );
          const NOREG_ID = r.NOREG_ID;
          await TNoregDoc.bulkCreate(
            [
              { NOREG_ID, NOREG_DOC_CODE: "1009", NOREG_DOC_NO: `HACCP/CONTOH/${urut}`, NOREG_DOC_GRADE: "A", NOREG_DOC_PRODUCT: "Frozen tuna loin" },
              { NOREG_ID, NOREG_DOC_CODE: "1011" },
              { NOREG_ID, NOREG_DOC_CODE: "1012" },
            ],
            { transaction }
          );
          if (neg === "VN") {
            await TNoregAppendix.create(
              {
                NOREG_ID,
                APX_PRODUCT: "Frozen tuna loin",
                APX_FARMING: "Java Sea; processed at the registered plant",
                APX_HACCP_NO: `HACCP/CONTOH/${urut} (Frozen tuna loin)`,
              },
              { transaction }
            );
          }
          urut++;
        }
      }
    });
    console.log("✅ 6 permohonan contoh dibuat.");
    process.exit(0);
  } catch (err) {
    console.error("❌ Gagal seeding:", err.message);
    process.exit(1);
  }
})();
