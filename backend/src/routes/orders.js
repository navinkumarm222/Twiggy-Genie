
import express from "express";
import authenticate from "../middleware/authenticate.js";
import {
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder
} from "../services/orderService.js";

import pool from "../database/db.js";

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

router.get("/history", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        o.id,
        o.status,
        o.total,
        o.delivery_address,
        o.created_at,
        r.name AS restaurant_name,
        COALESCE(
          json_agg(
            json_build_object(
              'dish_name', oi.dish_name,
              'quantity', oi.quantity,
              'unit_price', oi.unit_price
            )
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
        ) AS items
      FROM orders o
      JOIN restaurants r ON r.id = o.restaurant_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.user_id = $1
      GROUP BY o.id, r.name
      ORDER BY o.created_at DESC
      LIMIT 30
    `, [req.user.id]);

    res.json({ orders: result.rows });
  } catch (error) {
    console.error("Order history error:", error);
    res.status(500).json({ error: "Could not fetch order history" });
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
