const jwt = require("jsonwebtoken");

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET belum diisi di backend/.env.");
const secret = Buffer.from(process.env.JWT_SECRET, "base64");

const jwtMiddleware = (req, res, next) => {
  const token = /^Bearer (\S+)$/i.exec(req.get("Authorization") || "")?.[1];
  if (!token) return res.status(401).json({ error: "Token tidak ditemukan. Silakan login kembali." });

  try {
    req.user = jwt.verify(token, secret, { algorithms: ["HS512"] });
  } catch (err) {
    console.error("JWT Verify Error:", err.message);
    return res.status(401).json({ error: "Sesi login tidak valid atau sudah berakhir. Silakan login kembali." });
  }
  next();
};

module.exports = jwtMiddleware;
