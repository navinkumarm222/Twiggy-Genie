import pool from "../database/db.js";

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}


export async function addToCart(user, dishId, quantity = 1, replaceCart = false) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 25) {
    fail("Quantity must be an integer between 1 and 25");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize all cart modifications for this user.
    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [user.id]
    );

    const dishResult = await client.query(
      `SELECT d.*, r.is_open
       FROM dishes d
       JOIN restaurants r ON r.id = d.restaurant_id
       WHERE d.id = $1`,
      [dishId]
    );

    if (!dishResult.rows.length) fail("Dish not found", 404);

    const dish = dishResult.rows[0];

    if (!dish.is_open) fail("Restaurant is currently closed");

    const allowed =
      (user.dietary === "veg" && dish.veg_type === "veg") ||
      (user.dietary === "jain" && dish.jain_friendly) ||
      (user.dietary === "eggetarian" &&
        ["veg", "egg"].includes(dish.veg_type)) ||
      user.dietary === "nonveg";

    if(!allowed) fail("Dish violates your dietary preference", 403);

    const userAllergens = (user.allergens || []).map(a => a.toLowerCase());
    const dishAllergens = (dish.allergens || []).map(a => a.toLowerCase());

    if (dishAllergens.some(a => userAllergens.includes(a))) {
      fail("Dish contains an allergen in your profile", 403);
    }

    const cartResult = await client.query(
      `INSERT INTO carts (user_id, restaurant_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE
       SET restaurant_id = COALESCE(carts.restaurant_id, EXCLUDED.restaurant_id),
           updated_at = NOW()
       RETURNING *`,
      [user.id, dish.restaurant_id]
    );

    const cart = cartResult.rows[0];

    if (cart.restaurant_id !== dish.restaurant_id) {
      if (!replaceCart) {
        fail("Cart belongs to another restaurant. Set replace_cart=true to clear and switch.");
      }

      await client.query(
        "DELETE FROM cart_items WHERE cart_id = $1",
        [cart.id]
      );

      await client.query(
        `UPDATE carts
         SET restaurant_id = $2
         WHERE id = $1`,
        [cart.id, dish.restaurant_id]
      );
    }

    const itemResult = await client.query(
      `INSERT INTO cart_items (cart_id, dish_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, dish_id)
       DO UPDATE
       SET quantity = cart_items.quantity + EXCLUDED.quantity
       WHERE cart_items.quantity + EXCLUDED.quantity <= 25
       RETURNING id`,
      [cart.id, dishId, quantity]
    );

    if (!itemResult.rows.length) {
      fail("Maximum quantity per dish is 25");
    }

    await client.query(
      `UPDATE carts
       SET version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [cart.id]
    );

    await client.query("COMMIT");
    return await viewCart(user.id);

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
}

export async function viewCart(userId) {
  const result = await pool.query(
    `SELECT
       c.id AS cart_id,
       c.restaurant_id,
       r.name AS restaurant_name,
       c.version,
       ci.dish_id,
       d.name AS dish_name,
       d.veg_type,
       d.allergens,
       d.price,
       ci.quantity,
       (d.price * ci.quantity) AS subtotal
     FROM carts c
     JOIN restaurants r ON r.id = c.restaurant_id
     LEFT JOIN cart_items ci ON ci.cart_id = c.id
     LEFT JOIN dishes d ON d.id = ci.dish_id
     WHERE c.user_id = $1
     ORDER BY d.name`,
    [userId]
  );

  if (!result.rows.length) {
    return { items: [], total: 0 };
  }

  const items = result.rows
    .filter(row => row.dish_id !== null)
    .map(({ dish_id, dish_name, veg_type, allergens, price, quantity, subtotal }) => ({
      dish_id,
      dish_name,
      veg_type,
      allergens,
      price,
      quantity,
      subtotal
    }));

  return {
    cart_id: result.rows[0].cart_id,
    restaurant_id: result.rows[0].restaurant_id,
    restaurant_name: result.rows[0].restaurant_name,
    version: result.rows[0].version,
    items,
    total: items.reduce((sum, item) => sum + Number(item.subtotal), 0)
  };
}



export async function removeFromCart(userId, dishId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId]
    );

    const result = await client.query(
      `DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id
         AND c.user_id = $1
         AND ci.dish_id = $2
       RETURNING ci.id`,
      [userId, dishId]
    );

    if (!result.rows.length) {
      fail("Cart item not found", 404);
    }

    await client.query(
      `UPDATE carts
       SET version = version + 1, updated_at = NOW()
       WHERE user_id = $1`,
      [userId]
    );

    await client.query("COMMIT");
    return await viewCart(userId);

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function clearCart(userId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId]
    );

    await client.query(
      `DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id AND c.user_id = $1`,
      [userId]
    );

    await client.query(
      `UPDATE carts
       SET restaurant_id = NULL,
           version = version + 1,
           updated_at = NOW()
       WHERE user_id = $1`,
      [userId]
    );

    await client.query("COMMIT");
    return await viewCart(userId);

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
