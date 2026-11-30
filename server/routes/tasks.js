const express = require("express");
const router = express.Router();
const Task = require("../models/Task");

router.get("/", async (req, res) => {
  const tasks = await Task.find({ userId: req.userId }).lean();
  res.json(tasks);
});

router.post("/", async (req, res) => {
  if (!req.body.title) return res.status(400).json({ error: "title is required" });
  const task = await Task.create({ title: req.body.title, userId: req.userId });
  res.status(201).json(task);
});

router.delete("/:id", async (req, res) => {
  const deleted = await Task.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: "Not found" });
  res.json({ message: "Deleted" });
});

module.exports = router;
