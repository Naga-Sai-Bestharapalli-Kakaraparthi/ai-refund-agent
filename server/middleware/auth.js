const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const config = require("../config");

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing bearer token" });
  }

  try {
    const payload = jwt.verify(token, config.JWT_SECRET);
    if (!payload.sub || !mongoose.Types.ObjectId.isValid(payload.sub)) {
      return res.status(401).json({ error: "Invalid token subject" });
    }
    req.userId = payload.sub;
    req.userEmail = payload.email;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = authMiddleware;
