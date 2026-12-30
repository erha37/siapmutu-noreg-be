const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_surat_det — TABEL BARU: permohonan yang termuat dalam surat/nodin.
// Indeks unik (JENIS, NOREG_ID) menjamin satu permohonan hanya berada pada satu
// surat dan satu nodin, juga bila dua petugas menyimpan bersamaan.
const TNoregSuratDet = sequelize.define(
  "t_noreg_surat_det",
  {
    DET_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    SURAT_ID: { type: DataTypes.BIGINT, allowNull: false },
    JENIS: { type: DataTypes.STRING(5), allowNull: false },
    NOREG_ID: { type: DataTypes.BIGINT, allowNull: false },
  },
  {
    tableName: "t_noreg_surat_det",
    timestamps: false,
    charset: "utf8mb4",
    indexes: [
      { name: "UQ_DET_JENIS_NOREG", unique: true, fields: ["JENIS", "NOREG_ID"] },
      { name: "IDX_DET_SURAT", fields: ["SURAT_ID"] },
    ],
  }
);

module.exports = TNoregSuratDet;
