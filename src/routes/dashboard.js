const express = require("express");
const c = require("../controllers/dashboardController");

const router = express.Router();

router.get("/", c.ringkasan);

module.exports = router;
