require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { sequelize } = require("./src/models");
const { router: permohonanRoutes } = require("./src/routes/permohonan");
const { router: dokumenRoutes } = require("./src/routes/dokumen");
const suratRoutes = require("./src/routes/surat");
const metaRoutes = require("./src/routes/meta");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
// Unggahan berkas dibaca mentah, jadi dipasang sebelum express.json.
app.use("/api/dokumen", dokumenRoutes);
app.use(express.json({ limit: "2mb" }));

// Identitas untuk kolom USER_* dan riwayat. BELUM diverifikasi: header ini diisi
// frontend dari data login, bukan dari token yang divalidasi server.
app.use((req, res, next) => {
  const id = Number(req.get("X-User-Id"));
  let nama = "";
  try {
    nama = decodeURIComponent(req.get("X-User-Name") || "").slice(0, 80);
  } catch {
    // header rusak: biarkan kosong
  }
  req.pengguna = { id: Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null, nama };
  next();
});

app.get("/api/health", async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ ok: true, db: process.env.DB_NAME, host: process.env.DB_HOST });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use("/api/meta", metaRoutes);
app.use("/api/permohonan", permohonanRoutes);
app.use("/api/surat", suratRoutes);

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
