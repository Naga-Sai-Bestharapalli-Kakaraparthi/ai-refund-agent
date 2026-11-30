require("dotenv").config();

module.exports = {
  PORT: parseInt(process.env.PORT || "5000", 10),
  MONGO_URI: process.env.MONGO_URI || "mongodb://localhost:27017/refund_agent",
  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",
  JWT_SECRET: process.env.JWT_SECRET || "dev-secret-change-me",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  CONFIRMATION_TTL_SECONDS: 300,
  IDEMPOTENCY_TTL_SECONDS: 86400,
  RATE_LIMIT_MAX: 20,
  RATE_LIMIT_WINDOW_SECONDS: 60,
  REFUND_AUTO_APPROVE_LIMIT_PAISE: 100000,
  REFUND_WINDOW_DAYS: 14,
};
