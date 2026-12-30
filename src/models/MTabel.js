const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// m_tabel — master referensi (skema asli ppkonline). JENIS berupa kode 3 digit,
// mis. '044' = status noreg (NR01..NR10), '045' = grade, '047' = dokumen noreg.
const MTabel = sequelize.define(
  "m_tabel",
  {
    JENIS: { type: DataTypes.STRING(3), primaryKey: true },
    KODE: { type: DataTypes.STRING(10), primaryKey: true },
    URAIAN: { type: DataTypes.STRING(400), allowNull: false },
    DESKRIPSI: DataTypes.STRING(200),
    KETERANGAN: DataTypes.STRING(100),
    NOURUT: DataTypes.INTEGER,
    ID_SSM: DataTypes.STRING(5),
    KODE_NSW: DataTypes.STRING(5),
  },
  { tableName: "m_tabel", timestamps: false }
);

module.exports = MTabel;
