import express from "express";
import authenticate from "../middleware/authenticate.js";
import { addToCart, viewCart, removeFromCart, clearCart } from "../services/cartService.js";

const router = express.Router();

router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const cart = await viewCart(req.user.id);
    res.json(cart);
  } catch (error) {
    console.error("View cart error:", error);
    res.status(500).json({ error: "Could not retrieve cart" });
  }
});

router.post("/items", async (req, res) => {
  try {
    const { dish_id, quantity = 1, replace_cart = false } = req.body;

    if (!dish_id) {
      return res.status(400).json({ error: "dish_id is required" });
    }

    if (typeof replace_cart !== "boolean") {
      return res.status(400).json({ error: "replace_cart must be boolean" });
    }

    const cart = await addToCart(req.user, dish_id, quantity, replace_cart);
    res.status(200).json({ message: "Item added to cart", cart });
  } catch (error) {
    console.error("Add to cart error:", error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not add item to cart"
    });
  }
});

router.delete("/items/:dishId", async (req, res) => {
  try {
    const cart = await removeFromCart(
      req.user.id,
      req.params.dishId
    );

    res.json({ message: "Item removed", cart });
  } catch (error) {
    console.error("Remove cart item error:", error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not remove item"
    });
  }
});


router.delete("/", async (req, res) => {
  try {
    const cart = await clearCart(req.user.id);
    res.json({ message: "Cart cleared", cart });
  } catch (error) {
    console.error(error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : "Could not clear cart"
    });
  }
});

export default router;
