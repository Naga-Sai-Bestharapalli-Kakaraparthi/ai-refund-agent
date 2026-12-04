const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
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

app.use("/api/tasks", authMiddleware, taskRoutes);

app.use(
  "/api/agent",
  authMiddleware,
  rateLimitMiddleware,
  idempotencyMiddleware,
  agentRoutes
);

app.use((err, req, res, next) => {
  logger.error({ error: err.message, path: req.path }, "Unhandled express error");
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  await mongoose.connect(config.MONGO_URI);
  logger.info("MongoDB connected");
  if (process.env.VERCEL !== "1") {
    app.listen(config.PORT, () =>
      logger.info({ port: config.PORT }, "Server listening")
    );
  }
}

start().catch((err) => {
  logger.error({ error: err.message }, "Fatal startup error");
  process.exit(1);
});

module.exports = app;
