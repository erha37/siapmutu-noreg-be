const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// m_trader — master pelaku usaha/UPI (skema asli ppkonline). Aplikasi ini hanya
// MEMBACA tabel ini; pendaftaran akun dilakukan di SiapMutu.
const MTrader = sequelize.define(
  "m_trader",
  {
    KODE_TRADER: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    ID_SSM: DataTypes.INTEGER,
    JENIS_USAHA: DataTypes.STRING(1),
    NOMOR_KUSUKA: DataTypes.STRING(16),
    NAMA: DataTypes.STRING(100),
    NPWP: DataTypes.STRING(25),
    NO_IZIN: DataTypes.STRING(50),
    ALAMAT: DataTypes.STRING(300),
    PROPINSI: DataTypes.STRING(4),
    KOTA: DataTypes.STRING(4),
    KODEPOS: DataTypes.STRING(10),
    TELEPON: DataTypes.STRING(20),
    EMAIL: DataTypes.STRING(70),
    EMAIL_PNBP: DataTypes.STRING(100),
    KETERANGAN: DataTypes.STRING(200),
    NO_INSTALASI: DataTypes.STRING(50),
    TGL_DAFTAR: DataTypes.DATE,
    FILE_ID: { type: DataTypes.STRING(20), allowNull: false },
    STATUS: DataTypes.STRING(1),
    LAST_UPDATED: DataTypes.DATE,
  },
  { tableName: "m_trader", timestamps: false }
);

module.exports = MTrader;
