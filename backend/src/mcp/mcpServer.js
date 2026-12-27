import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  searchRestaurants,
  getMenu
} from "../services/restaurantService.js";

import {
  addToCart,
  viewCart,
  removeFromCart,
  clearCart
} from "../services/cartService.js";

import {
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder
} from "../services/orderService.js";

function success(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }]
  };
}

function failure(error) {
  return {
    isError: true,
    content: [{
      type: "text",
      text: error.message || "Twiggy operation failed"
    }]
  };
}

function registerTool(server, name, description, schema, handler) {
  server.registerTool(name, {
    description,
    inputSchema: schema
  }, async (args) => {
    try {
      return success(await handler(args));
    } catch (error) {
      console.error(`MCP tool ${name} failed:`, error);
      return failure(error);
    }
  });
}

export function createTwiggyMcpServer(user) {
  const server = new McpServer({
    name: "twiggy-commerce",
    version: "1.0.0"
  });

  // 1. Search restaurants
  registerTool(
    server,
    "search_restaurants",
    "Search open restaurants using city, name, cuisine, budget, rating and ETA filters. Respects the authenticated user's dietary and allergen profile.",
    {
      city: z.string().optional(),
      name: z.string().optional(),
      cuisine: z.string().optional(),
      max_price: z.number().positive().optional(),
      min_rating: z.number().min(0).max(5).optional(),
      max_eta: z.number().positive().optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional()
    },
    args => searchRestaurants(user, args)
  );

  // 2. Get menu
  registerTool(
    server,
    "get_menu",
    "Get a restaurant's menu, filtered according to the authenticated user's dietary and allergen restrictions.",
    {
      restaurant_id: z.string()
    },
    args => getMenu(user, args.restaurant_id)
  );

  // 3. Add to cart
  registerTool(
    server,
    "add_to_cart",
    "Add a dish to the user's cart. Set replace_cart=true only when the user explicitly agrees to replace items from another restaurant.",
    {
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(50).optional(),
      replace_cart: z.boolean().optional()
    },
    args => addToCart(
      user,
      args.dish_id,
      args.quantity ?? 1,
      args.replace_cart ?? false
    )
  );

  // 4. View cart
  registerTool(
    server,
    "view_cart",
    "View the authenticated user's current cart and total.",
    {},
    () => viewCart(user.id)
  );

  // 5. Preview order
  registerTool(
    server,
    "preview_order",
    "Calculate the cart total and create a short-lived confirmation ID. Always show the returned preview to the user and wait for explicit confirmation before placing the order.",
    {},
    () => previewOrder(user)
  );

  // 6. Place order
  registerTool(
    server,
    "place_order",
    "Place an order using a valid confirmation ID from preview_order. Never call without the user's explicit confirmation. Orders above ₹2000 require additional acknowledgement.",
    {
      confirmation_id: z.string(),
      acknowledge_large_order: z.boolean().optional()
    },
    args => placeOrder(
      user,
      args.confirmation_id,
      args.acknowledge_large_order ?? false
    )
  );

  // 7. Track order
  registerTool(
    server,
    "track_order",
    "Track an order belonging to the authenticated user.",
    {
      order_id: z.string()
    },
    args => trackOrder(user.id, args.order_id)
  );

  // 8. Cancel order
  registerTool(
    server,
    "cancel_order",
    "Cancel an eligible order belonging to the authenticated user. Only PLACED and ACCEPTED orders can be cancelled.",
    {
      order_id: z.string()
    },
    args => cancelOrder(user.id, args.order_id)
  );

  return server;
}
