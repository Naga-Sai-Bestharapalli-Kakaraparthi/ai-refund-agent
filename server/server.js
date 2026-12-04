const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const config = require("./config");
const authMiddleware = require("./middleware/auth");
const rateLimitMiddleware = require("./middleware/rateLimit");
const idempotencyMiddleware = require("./middleware/idempotency");
const taskRoutes = require("./routes/tasks");
const agentRoutes = require("./routes/agent");
const logger = require("./agent/logger");

const app = express();
app.use(cors());
app.use(express.json({ limit: "256kb" }));

app.get("/health", (req, res) => res.json({ ok: true }));

// Serve root index.html and static assets
app.use(express.static(path.join(__dirname, "..")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../index.html"));
});

// Issue a short-lived demo token so the browser UI can call /api/agent directly
app.get("/api/demo-token", (req, res) => {
  const token = jwt.sign(
    { sub: "000000000000000000000001", email: "test@example.com" },
    config.JWT_SECRET,
    { expiresIn: "1h" }
  );
  res.json({ token });
});

app.use("/api/tasks", authMiddleware, taskRoutes);
app.use("/api/agent", authMiddleware, rateLimitMiddleware, idempotencyMiddleware, agentRoutes);

app.use((err, req, res, next) => {
  logger.error({ error: err.message, path: req.path }, "Unhandled express error");
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  await mongoose.connect(config.MONGO_URI);
  logger.info("MongoDB connected");

  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, "Server listening");
  });

  const shutdown = (signal) => {
    logger.info({ signal }, "Shutting down");
    server.close(() => {
      mongoose.disconnect().then(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

if (process.env.VERCEL !== "1") {
  start().catch((err) => {
    logger.error({ error: err.message }, "Fatal startup error");
    process.exit(1);
  });
}

module.exports = app;
