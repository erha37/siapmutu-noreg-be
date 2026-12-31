const express = require("express");
const c = require("../controllers/dokumenController");

const router = express.Router();

router.get("/:y/:m/:nama", c.bukaBerkas);

module.exports = router;
