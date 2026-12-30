require("dotenv").config();
const { Sequelize } = require("sequelize");

// Koneksi ke database MySQL lokal (ppkonline) sesuai arsitektur basis data
// pada Bab 6 dokumen probis (database ppkonline).
// Nilai host/kredensial dibaca dari .env sehingga mudah disesuaikan ke
// lingkungan lokal (localhost) maupun server yang sebenarnya.
const sequelize = new Sequelize(
  process.env.DB_NAME || "ppkonline",
  process.env.DB_USER || "root",
  process.env.DB_PASS || "",
  {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    dialect: process.env.DB_DIALECT || "mysql",
    logging: process.env.SQL_LOGGING === "true" ? console.log : false,
    // Kolom DATETIME di ppkonline berisi waktu lokal (WIB), bukan UTC.
    timezone: "+07:00",
    define: {
      // Nama tabel & nama kolom ditentukan eksplisit per-model (lihat masing-masing
      // model) agar sesuai PERSIS dengan skema yang sudah ada di database
      // ppkonline (m_tabel, m_trader, t_noreg, t_noreg_appendix, t_noreg_doc).
      freezeTableName: true,
      timestamps: false,
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  }
);

module.exports = sequelize;
