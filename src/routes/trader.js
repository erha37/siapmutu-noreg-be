const express = require("express");
const c = require("../controllers/traderController");
const { khususPelaku } = require("../middleware/pengguna");

const router = express.Router();

router.use(khususPelaku);

router.get("/", c.status);
router.post("/cari", c.cari);
router.post("/", c.cocokkan);

module.exports = router;
