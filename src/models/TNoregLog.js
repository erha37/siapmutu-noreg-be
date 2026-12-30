const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_log — TABEL BARU: riwayat proses per permohonan.
// NOREG_NOTE pada t_noreg hanya 500 karakter dan sudah dipakai untuk catatan
// penolakan, sehingga tidak dapat menampung riwayat.
const TNoregLog = sequelize.define(
  "t_noreg_log",
  {
    LOG_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    NOREG_ID: { type: DataTypes.BIGINT, allowNull: false },
    AKTOR: { type: DataTypes.STRING(150), allowNull: false },
    AKSI: { type: DataTypes.STRING(255), allowNull: false },
    CATATAN: DataTypes.TEXT,
    USER_ID: DataTypes.INTEGER,
    TANGGAL: { type: DataTypes.DATE, allowNull: false },
  },
  {
    tableName: "t_noreg_log",
    timestamps: false,
    charset: "utf8mb4",
    indexes: [{ name: "IDX_LOG_NOREG", fields: ["NOREG_ID"] }],
  }
);

module.exports = TNoregLog;
