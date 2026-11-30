const redis = require("../redis");
const config = require("../config");
const logger = require("../agent/logger");

async function idempotencyMiddleware(req, res, next) {
  const key = req.headers["idempotency-key"];
  if (!key) {
    return res.status(400).json({ error: "Idempotency-Key header is required on POST /api/agent" });
  }
  if (key.length < 8 || key.length > 128) {
    return res.status(400).json({ error: "Idempotency-Key must be 8–128 characters" });
  }

  const cacheKey = `idem:${req.userId}:${key}`;

  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      logger.info({ userId: req.userId, key }, "Idempotent replay served from cache");
      return res.status(200).json(JSON.parse(cached));
    }
  } catch (err) {
    logger.error({ error: err.message }, "Idempotency lookup failed — proceeding");
  }

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      redis
        .set(cacheKey, JSON.stringify(body), "EX", config.IDEMPOTENCY_TTL_SECONDS)
        .catch((err) => logger.error({ error: err.message }, "Idempotency write failed"));
    }
    return originalJson(body);
  };

  next();
}

module.exports = idempotencyMiddleware;
