const express = require("express");
const c = require("../controllers/metaController");

const router = express.Router();

router.get("/", c.aturanFormulir);

module.exports = router;
