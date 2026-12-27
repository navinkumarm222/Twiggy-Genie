
import express from "express";
import authenticate from "../middleware/authenticate.js";
import {
  searchRestaurants,
  getMenu
} from "../services/restaurantService.js";

const router = express.Router();

router.get("/", authenticate, async (req, res) => {
  try {
    const restaurants = await searchRestaurants(req.user, req.query);
    res.json({ count: restaurants.length, restaurants });
  } catch (error) {
    console.error("Restaurant search error:", error);
    res.status(500).json({ error: "Restaurant search failed" });
  }
});

router.get("/:id/menu", authenticate, async (req, res) => {
  try {
    const menu = await getMenu(req.user, req.params.id);

    if (!menu) return res.status(404).json({ error: "Restaurant not found" });

    res.json(menu);
  } catch (error) {
    console.error("Menu retrieval error:", error);
    res.status(500).json({ error: "Could not retrieve menu" });
  }
});

export default router;
