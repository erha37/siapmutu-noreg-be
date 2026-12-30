const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg — data utama permohonan (skema asli ppkonline).
//  - NOREG_STATUS  : kode m_tabel JENIS='044' (NR01..NR10), lihat workflow/stages.js.
//  - NOREG_PRODUCT : jenis produk dipisah '#', mis. "Fresh#Frozen#".
//  - NOREG_SERT_NO : nomor registrasi yang diberikan NEGARA TUJUAN (mis. "VR. B-751-12").
//  - NOREG_REF_NO  : nomor SERTIFIKAT PENGESAHAN (mis. "1140/MM/NOREG/VR/XI/2026").
//    (Isi kedua kolom ini mengikuti data yang sudah ada, bukan nama kolomnya.)
const TNoreg = sequelize.define(
  "t_noreg",
  {
    NOREG_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    NOREG_NO: DataTypes.STRING(50),
    NOREG_TGL: DataTypes.DATE,
    KODE_TRADER: DataTypes.INTEGER,
    KODE_UPT: DataTypes.STRING(7),
    NOREG_NEG: DataTypes.STRING(3),
    NOREG_TUJUAN: DataTypes.STRING(500),
    NOREG_UPI_ID: DataTypes.BIGINT,
    NOREG_UPI_NAMA: DataTypes.STRING(50),
    NOREG_UPI_PEMILIK: DataTypes.STRING(50),
    NOREG_UPI_ALAMAT: DataTypes.STRING(300),
    NOREG_UPI_PROP: DataTypes.STRING(4),
    NOREG_UPI_KOTA: DataTypes.STRING(4),
    NOREG_UPI_TELP: DataTypes.STRING(30),
    NOREG_UPI_FAX: DataTypes.STRING(30),
    NOREG_UPI_EMAIL: DataTypes.STRING(100),
    NOREG_PRODUCT: DataTypes.STRING(300),
    NOREG_SERT_NO: DataTypes.STRING(100),
    NOREG_SERT_TGL: DataTypes.DATE,
    NOREG_SERT_BERLAKU: DataTypes.DATE,
    NOREG_REF_NO: DataTypes.STRING(100),
    NOREG_SURAT_NO: DataTypes.STRING(100),
    NOREG_SURAT_TGL: DataTypes.DATE,
    PEJABAT_ID: DataTypes.BIGINT,
    NOREG_TTD_NAMA: DataTypes.STRING(250),
    NOREG_TTD_NO: DataTypes.STRING(100),
    NOREG_TTD_JABATAN: DataTypes.STRING(250),
    NOREG_TTD_JABATAN_EN: DataTypes.STRING(250),
    NOREG_TTD_TEMPAT: DataTypes.STRING(100),
    NOREG_NOTE: DataTypes.STRING(500),
    NOREG_STATUS: DataTypes.STRING(4),
    USER_CREATE: DataTypes.INTEGER,
    DATE_CREATE: DataTypes.DATE,
    USER_UPDATE: DataTypes.INTEGER,
    LAST_UPDATE: DataTypes.DATE,
  },
  { tableName: "t_noreg", timestamps: false }
);

module.exports = TNoreg;
