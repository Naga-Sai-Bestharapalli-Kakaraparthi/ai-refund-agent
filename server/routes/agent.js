const express = require("express");
const router = express.Router();
const { v4: uuid } = require("uuid");
const { runAgent } = require("../agent/loop");
const logger = require("../agent/logger");

router.post("/", async (req, res) => {
  const { message, confirmationToken } = req.body;

  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "message is required" });
  }
  if (confirmationToken && typeof confirmationToken !== "string") {
    return res.status(400).json({ error: "confirmationToken must be a string" });
  }

  const requestId = uuid();

  try {
    const result = await runAgent({
      userMessage: message.trim(),
      userId: req.userId,
      requestId,
      confirmationToken: confirmationToken || null,
    });
    res.json(result);
  } catch (err) {
    logger.error({ requestId, error: err.message }, "Agent route unhandled error");
    res.status(500).json({ error: "Internal agent error", requestId });
  }
});

module.exports = router;
