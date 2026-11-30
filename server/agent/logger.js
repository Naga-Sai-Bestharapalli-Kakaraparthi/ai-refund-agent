const pino = require("pino");
const config = require("../config");

const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers['x-api-key']",
      "*.password",
      "*.passwordHash",
      "*.apiKey",
      "*.token",
      "*.confirmationToken",
    ],
    censor: "[REDACTED]",
  },
  formatters: { level: (label) => ({ level: label }) },
});

module.exports = logger;
