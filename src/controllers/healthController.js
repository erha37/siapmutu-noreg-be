const { sequelize } = require("../models");

const cekDatabase = async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ ok: true, db: process.env.DB_NAME, host: process.env.DB_HOST });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
};

module.exports = { cekDatabase };
