const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_trader — TABEL BARU: pencocokan kodeTrader dari login SiapMutu dengan
// KODE_TRADER di m_trader, karena keduanya berasal dari database berbeda.
// KODE_TRADER menjadi kunci utama supaya satu perusahaan tidak dicocokkan dua akun login.
const TNoregTrader = sequelize.define(
  "t_noreg_trader",
  {
    KODE_TRADER: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: false },
    KODE_TRADER_LOGIN: { type: DataTypes.INTEGER, allowNull: false },
    NPWP: { type: DataTypes.STRING(16), allowNull: false },
    USER_CREATE: { type: DataTypes.STRING(100), allowNull: false },
    DATE_CREATE: { type: DataTypes.DATE, allowNull: false },
  },
  {
    tableName: "t_noreg_trader",
    timestamps: false,
    charset: "utf8mb4",
    indexes: [{ name: "IDX_TRADER_LOGIN", fields: ["KODE_TRADER_LOGIN"] }],
  }
);

module.exports = TNoregTrader;
