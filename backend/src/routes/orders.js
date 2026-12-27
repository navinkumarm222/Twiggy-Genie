
import express from "express";
import authenticate from "../middleware/authenticate.js";
import {
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder
} from "../services/orderService.js";

const router = express.Router();
router.use(authenticate);

router.post("/preview", async (req, res) => {
  try {
    const preview = await previewOrder(req.user);
    res.json(preview);
  } catch (error) {
    console.error("Preview error:", error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not preview order"
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const { confirmation_id, acknowledge_large_order = false } = req.body;

    if (typeof acknowledge_large_order !== "boolean") {
      return res.status(400).json({
        error: "acknowledge_large_order must be boolean"
      });
    }

    const result = await placeOrder(
      req.user,
      confirmation_id,
      acknowledge_large_order
    );

    res.status(201).json(result);
  } catch (error) {
    console.error("Place order error:", error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not place order"
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const order = await trackOrder(req.user.id, req.params.id);
    res.json(order);
  } catch (error) {
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not track order"
    });
  }
});

router.post("/:id/cancel", async (req, res) => {
  try {
    const result = await cancelOrder(req.user.id, req.params.id);
    res.json({ message: "Order cancelled", order: result });
  } catch (error) {
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not cancel order"
    });
  }
});

export default router;
