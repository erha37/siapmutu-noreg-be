const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_doc — lampiran dokumen (skema asli ppkonline). Satu permohonan boleh
// memiliki beberapa sertifikat HACCP (satu baris per produk).
const TNoregDoc = sequelize.define(
  "t_noreg_doc",
  {
    NOREG_DOC_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    NOREG_ID: DataTypes.BIGINT,
    NOREG_DOC_CODE: DataTypes.STRING(4),
    NOREG_DOC_NO: DataTypes.STRING(100),
    NOREG_DOC_DATE: DataTypes.DATE,
    NOREG_DOC_EXPIRY: DataTypes.DATE,
    NOREG_DOC_GRADE: DataTypes.STRING(1),
    NOREG_DOC_PRODUCT: DataTypes.STRING(300),
    NOREG_DOC_FILE: DataTypes.STRING(500),
    USER_UPDATE: DataTypes.INTEGER,
    LAST_UPDATE: DataTypes.DATE,
  },
  { tableName: "t_noreg_doc", timestamps: false }
);

module.exports = TNoregDoc;
