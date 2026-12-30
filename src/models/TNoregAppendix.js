const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// t_noreg_appendix — isian Appendix 3 (skema asli ppkonline). Business Name &
// Address diambil dari t_noreg.
const TNoregAppendix = sequelize.define(
  "t_noreg_appendix",
  {
    APX_ID: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    NOREG_ID: DataTypes.BIGINT,
    APX_PRODUCT: DataTypes.STRING(500),
    APX_FARMING: DataTypes.STRING(500),
    APX_PROCESS: DataTypes.STRING(1000),
    APX_FEED: DataTypes.STRING(500),
    APX_PACKING: DataTypes.STRING(500),
    APX_SSOP: DataTypes.STRING(1000),
    APX_GMP: DataTypes.STRING(1000),
    APX_CCP: DataTypes.STRING(1000),
    APX_TAGGING: DataTypes.STRING(1000),
    APX_REQUISITE_NO: DataTypes.STRING(500),
    APX_HACCP_NO: DataTypes.STRING(900),
    USER_CREATE: DataTypes.INTEGER,
    LAST_UPDATE: DataTypes.DATE,
  },
  { tableName: "t_noreg_appendix", timestamps: false }
);

module.exports = TNoregAppendix;
