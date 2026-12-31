const express = require("express");
const c = require("../controllers/healthController");

const router = express.Router();

router.get("/", c.cekDatabase);

module.exports = router;
