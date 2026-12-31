const sequelize = require("../config/database");

module.exports = {
  sequelize,
  MTrader: require("./MTrader"),
  MTabel: require("./MTabel"),
  TNoreg: require("./TNoreg"),
  TNoregAppendix: require("./TNoregAppendix"),
  TNoregDoc: require("./TNoregDoc"),
  TNoregLog: require("./TNoregLog"),
  TNoregSurat: require("./TNoregSurat"),
  TNoregSuratDet: require("./TNoregSuratDet"),
  TNoregTrader: require("./TNoregTrader"),
};
