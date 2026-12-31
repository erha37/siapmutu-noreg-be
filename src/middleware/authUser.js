const authUser = (req, res, next) => {
  if (!req.user?.sub) return res.status(401).json({ error: "User tidak ditemukan di token." });
  req.userId = req.user.sub;
  next();
};

module.exports = authUser;
