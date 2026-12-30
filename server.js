require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { sequelize } = require("./src/models");
const { router: permohonanRoutes } = require("./src/routes/permohonan");
const { router: dokumenRoutes } = require("./src/routes/dokumen");
const suratRoutes = require("./src/routes/surat");
const metaRoutes = require("./src/routes/meta");
const { kenaliPengguna, khususPetugas } = require("./src/pengguna");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
// Unggahan berkas dibaca mentah, jadi dipasang sebelum express.json.
app.use("/api/dokumen", kenaliPengguna, dokumenRoutes);
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ ok: true, db: process.env.DB_NAME, host: process.env.DB_HOST });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use("/api/meta", metaRoutes);
app.use("/api/permohonan", kenaliPengguna, permohonanRoutes);
app.use("/api/surat", kenaliPengguna, khususPetugas, suratRoutes);

async function start() {
  try {
    await sequelize.authenticate();
    console.log(`✅ Terhubung ke MySQL (${process.env.DB_HOST}/${process.env.DB_NAME})`);
  } catch (err) {
    console.error("❌ Gagal terhubung ke database MySQL:", err.message);
    console.error(
      "   Pastikan MySQL lokal berjalan, database 'ppkonline' sudah dibuat, dan .env sudah sesuai.\n" +
        "   Jalankan: npm run db:sync sebelum menjalankan server."
    );
  }

  app.listen(PORT, () => {
    console.log(`SiapMutu NoReg backend berjalan di http://localhost:${PORT}`);
  });
}

start();
