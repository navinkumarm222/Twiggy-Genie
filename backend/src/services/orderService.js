import pool from "../database/db.js";

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

async function loadCart(client, userId) {
  const result = await client.query(
    `SELECT c.id AS cart_id, c.restaurant_id, c.version,
            r.name AS restaurant_name, r.is_open,
            ci.dish_id, ci.quantity, d.name AS dish_name,
            d.veg_type, d.jain_friendly, d.allergens,
            d.price, d.prep_minutes
     FROM carts c
     JOIN restaurants r ON r.id = c.restaurant_id
     LEFT JOIN cart_items ci ON ci.cart_id = c.id
     LEFT JOIN dishes d ON d.id = ci.dish_id
     WHERE c.user_id = $1
     ORDER BY d.name`,
    [userId]
  );

  if (!result.rows.length || !result.rows[0].dish_id) {
    fail("Your cart is empty");
  }

  return result.rows;
}

function validateDish(user, dish) {
  const allowed =
    (user.dietary === "veg" && dish.veg_type === "veg") ||
    (user.dietary === "jain" && dish.jain_friendly) ||
    (user.dietary === "eggetarian" &&
      ["veg", "egg"].includes(dish.veg_type)) ||
    user.dietary === "nonveg";

  if (!allowed) fail(`Dietary restriction violated by ${dish.dish_name}`, 403);

  const userAllergens = (user.allergens || []).map(a => a.toLowerCase());
  const dishAllergens = (dish.allergens || []).map(a => a.toLowerCase());

  if (dishAllergens.some(a => userAllergens.includes(a))) {
    fail(`Allergen restriction violated by ${dish.dish_name}`, 403);
  }
}

export async function previewOrder(user) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [user.id]
    );

    const rows = await loadCart(client, user.id);
    const first = rows[0];

    if (!first.is_open) fail("Restaurant is closed and cannot accept orders");

    for (const item of rows) {
      if (item.dish_id) validateDish(user, item);
    }

    const total = rows.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity,
      0
    );

    const budget = Number(user.default_budget);
    if (total > budget) {
      fail(`Cart total ₹${total.toFixed(2)} exceeds your budget of ₹${budget.toFixed(2)}`);
    }

    const result = await client.query(
      `INSERT INTO order_confirmations
       (user_id, cart_id, cart_version, total, expires_at)
       VALUES ($1, $2, $3, $4, NOW() + INTERVAL '5 minutes')
       RETURNING id, expires_at`,
      [user.id, first.cart_id, first.version, total]
    );

    await client.query("COMMIT");

    return {
      confirmation_id: result.rows[0].id,
      expires_at: result.rows[0].expires_at,
      restaurant: first.restaurant_name,
      items: rows.map(item => ({
        dish_id: item.dish_id,
        name: item.dish_name,
        quantity: item.quantity,
        unit_price: Number(item.price),
        subtotal: Number(item.price) * item.quantity
      })),
      total: Number(total.toFixed(2)),
      requires_additional_confirmation: total > 2500,
      message: "Review this order and explicitly confirm before placing it."
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function placeOrder(user, confirmationId, acknowledgeLargeOrder = false) {
  if (!confirmationId) fail("A valid confirmation_id is required");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [user.id]
    );

    const confirmationResult = await client.query(
      `SELECT * FROM order_confirmations
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [confirmationId, user.id]
    );

    if (!confirmationResult.rows.length) {
      fail("Invalid confirmation ID", 403);
    }

    const confirmation = confirmationResult.rows[0];

    if (confirmation.used_at) fail("Confirmation has already been used", 409);
    if (new Date(confirmation.expires_at) <= new Date()) {
      fail("Confirmation has expired. Preview your order again.", 410);
    }

    if (Number(confirmation.total) > 2500 && acknowledgeLargeOrder !== true) {
      fail("Order exceeds ₹2,500. Explicit additional confirmation is required.", 400);
    }

    const cartResult = await client.query(
      `SELECT * FROM carts WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [confirmation.cart_id, user.id]
    );

    if (!cartResult.rows.length) fail("Cart no longer exists", 409);

    const cart = cartResult.rows[0];

    if (cart.version !== confirmation.cart_version) {
      fail("Cart changed after preview. Preview the order again.", 409);
    }

    const rows = await loadCart(client, user.id);

    if (rows[0].cart_id !== confirmation.cart_id ||
        rows[0].restaurant_id !== cart.restaurant_id) {
      fail("Cart changed after preview. Preview again.", 409);
    }

    if (!rows[0].is_open) fail("Restaurant is closed", 400);

    for (const item of rows) {
      if (item.dish_id) validateDish(user, item);
    }

    const total = rows.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity,
      0
    );

    if (Math.abs(total - Number(confirmation.total)) > 0.01) {
      fail("Cart total changed. Preview the order again.", 409);
    }

    if (!user.address) {
      fail("Please add a delivery address to your profile before ordering", 400);
    }

    const orderResult = await client.query(
      `INSERT INTO orders
       (user_id, restaurant_id, status, total, delivery_address)
       VALUES ($1, $2, 'PLACED', $3, $4)
       RETURNING id, status, total, created_at`,
      [user.id, cart.restaurant_id, total, user.address]
    );

    const order = orderResult.rows[0];

    for (const item of rows) {
      await client.query(
        `INSERT INTO order_items
         (order_id, dish_id, dish_name, unit_price, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [order.id, item.dish_id, item.dish_name, item.price, item.quantity]
      );
    }

    await client.query(
      `UPDATE order_confirmations SET used_at = NOW() WHERE id = $1`,
      [confirmationId]
    );

    await client.query(
      `DELETE FROM cart_items WHERE cart_id = $1`,
      [cart.id]
    );

    await client.query(
      `UPDATE carts
       SET restaurant_id = NULL, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [cart.id]
    );

    await client.query("COMMIT");

    return {
      message: "Order placed successfully",
      order
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function trackOrder(userId, orderId) {
  const result = await pool.query(
    `SELECT o.id, o.status, o.total, o.created_at, o.updated_at,
            r.name AS restaurant_name,
            oi.dish_name, oi.unit_price, oi.quantity
     FROM orders o
     JOIN restaurants r ON r.id = o.restaurant_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1 AND o.user_id = $2`,
    [orderId, userId]
  );

  if (!result.rows.length) fail("Order not found", 404);

  const first = result.rows[0];

  return {
    id: first.id,
    status: first.status,
    total: first.total,
    restaurant: first.restaurant_name,
    created_at: first.created_at,
    updated_at: first.updated_at,
    items: result.rows
      .filter(row => row.dish_name)
      .map(row => ({
        name: row.dish_name,
        unit_price: row.unit_price,
        quantity: row.quantity
      }))
  };
}

export async function cancelOrder(userId, orderId) {
  const result = await pool.query(
    `UPDATE orders
     SET status = 'CANCELLED', updated_at = NOW()
     WHERE id = $1 AND user_id = $2
       AND status IN ('PLACED', 'ACCEPTED')
     RETURNING id, status`,
    [orderId, userId]
  );

  if (!result.rows.length) {
    fail("Order not found or can no longer be cancelled", 409);
  }

  return result.rows[0];
}
