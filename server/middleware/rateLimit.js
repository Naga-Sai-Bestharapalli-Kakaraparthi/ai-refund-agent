const redis = require("../redis");
const config = require("../config");
const logger = require("../agent/logger");

async function rateLimitMiddleware(req, res, next) {
  const key = `ratelimit:agent:${req.userId}`;
  const now = Date.now();
  const windowStart = now - config.RATE_LIMIT_WINDOW_SECONDS * 1000;

  try {
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    pipeline.zadd(key, now, `${now}:${Math.random()}`);
    pipeline.zcard(key);
    pipeline.pexpire(key, config.RATE_LIMIT_WINDOW_SECONDS * 1000);

    const results = await pipeline.exec();
    const count = results[2][1];

    if (count > config.RATE_LIMIT_MAX) {
      logger.warn({ userId: req.userId, count }, "Rate limit exceeded");
      return res.status(429).json({
        error: "Rate limit exceeded",
        retryAfterSeconds: config.RATE_LIMIT_WINDOW_SECONDS,
      });
    }
    next();
  } catch (err) {
    logger.error({ error: err.message }, "Rate limiter failed — failing open");
    next();
  }
}

module.exports = rateLimitMiddleware;
