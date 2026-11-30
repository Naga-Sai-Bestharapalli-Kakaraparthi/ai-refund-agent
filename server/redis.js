const Redis = require("ioredis");
const config = require("./config");

const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on("error", (err) => {
  console.error("[redis] error:", err.message);
});

module.exports = redis;
