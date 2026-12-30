const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_surat — TABEL BARU: satu surat permohonan ke negara tujuan
// (JENIS='SURAT') atau satu nota dinas (JENIS='NODIN'). Satu surat memuat banyak
// permohonan dari SATU negara (lihat t_noreg_surat_det).
const TNoregSurat = sequelize.define(
  "t_noreg_surat",
  {
    SURAT_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    JENIS: { type: DataTypes.STRING(5), allowNull: false },
    NEGARA_KODE: { type: DataTypes.STRING(3), allowNull: false },
    NEGARA_NAMA: DataTypes.STRING(100),
    NOMOR: DataTypes.STRING(100),
    TANGGAL: DataTypes.DATEONLY,
    LAMPIRAN: DataTypes.STRING(100),
    PERIHAL: DataTypes.STRING(255),
    KEPADA: DataTypes.TEXT,
    DARI: DataTypes.STRING(255),
    PEMBUKA: DataTypes.TEXT,
    PENUTUP: DataTypes.TEXT,
    TTD_NAMA: DataTypes.STRING(250),
    TTD_JABATAN: DataTypes.STRING(250),
    TTD_TEMPAT: DataTypes.STRING(100),
    STATUS: { type: DataTypes.STRING(15), allowNull: false },
    CATATAN: DataTypes.TEXT,
    NO_BALASAN: DataTypes.STRING(100),
    TGL_BALASAN: DataTypes.DATEONLY,
    USER_CREATE: DataTypes.INTEGER,
    DATE_CREATE: DataTypes.DATE,
    USER_UPDATE: DataTypes.INTEGER,
    LAST_UPDATE: DataTypes.DATE,
  },
  {
    tableName: "t_noreg_surat",
    timestamps: false,
    charset: "utf8mb4",
    indexes: [{ name: "IDX_SURAT_JENIS", fields: ["JENIS", "STATUS"] }],
  }
);

module.exports = TNoregSurat;
