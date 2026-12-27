import express from "express";
import authenticate from "../middleware/authenticate.js";
import { chatWithGenie } from "../services/genieService.js";

const router = express.Router();

router.post("/chat", authenticate, async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "message is required"
      });
    }

    if (!Array.isArray(history) || history.length > 30) {
      return res.status(400).json({
        error: "Invalid conversation history"
      });
    }

    const result = await chatWithGenie(
      req.user,
      req.headers.authorization,
      message.trim(),
      history
    );

    res.json(result);
  } catch (error) {
    console.error("Genie error:", error);
    res.status(500).json({
      error: error.message || "Genie request failed"
    });
  }
});

export default router;