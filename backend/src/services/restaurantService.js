import pool from "../database/db.js";

export async function searchRestaurants(user, filters = {}) {
  const {
    city, cuisine, max_price, min_rating,
    max_eta, lat, lng, name
  } = filters;

  const params = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  const conditions = ["r.is_open = TRUE"];

  conditions.push(`r.city = ${add(city || user.city)}`);

  if (name) {
       conditions.push(`r.name ILIKE ${add(`%${name.trim()}%`)}`);
  }

  if (cuisine) conditions.push(`LOWER(r.cuisine) = LOWER(${add(cuisine)})`);
  if (min_rating) conditions.push(`r.rating >= ${add(min_rating)}`);

  let dietCondition = "";
  if (user.dietary === "veg") dietCondition = "d.veg_type = 'veg'";
  else if (user.dietary === "jain") dietCondition = "d.jain_friendly = TRUE";
  else if (user.dietary === "eggetarian") dietCondition = "d.veg_type IN ('veg','egg')";
  else dietCondition = "TRUE";

  const allergenCondition = `NOT (d.allergens && ${add(user.allergens || [])}::TEXT[])`;
  const budget = Number(max_price ?? user.default_budget);

  const latitude = Number(lat);
  const longitude = Number(lng);
  const hasCoordinates =
    lat !== undefined && lng !== undefined &&
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180;

  let distanceSQL = "3.0";
  if (hasCoordinates) {
    const latParam = add(latitude);
    const lngParam = add(longitude);
    distanceSQL = `(6371 * acos(LEAST(1, GREATEST(-1,
      cos(radians(${latParam})) * cos(radians(r.lat)) *
      cos(radians(r.lng) - radians(${lngParam})) +
      sin(radians(${latParam})) * sin(radians(r.lat))
    ))))`;
  }

  const etaSQL = `(MIN(d.prep_minutes) + CEIL(${distanceSQL} / 0.4 * 60))`;

  const etaParam = max_eta ? add(max_eta) : null;

  const query = `
    SELECT r.id, r.name, r.city, r.cuisine, r.description,
           r.rating, r.price_band,
           ROUND(MIN(d.price), 2) AS starting_price,
           ${etaSQL} AS estimated_eta_minutes
    FROM restaurants r
    JOIN dishes d ON d.restaurant_id = r.id
    WHERE ${conditions.join(" AND ")}
      AND d.price <= ${add(budget)}
      AND ${dietCondition}
      AND ${allergenCondition}
    GROUP BY r.id
    ${etaParam ? `HAVING ${etaSQL} <= ${etaParam}` : ""}
    ORDER BY r.rating DESC
    LIMIT 30
  `;

  const result = await pool.query(query, params);
  return result.rows;
}

export async function getMenu(user, restaurantId) {
  const restaurant = await pool.query(
    `SELECT id, name, city, cuisine, rating, is_open
     FROM restaurants WHERE id = $1`,
    [restaurantId]
  );

  if (!restaurant.rows.length) return null;

  const result = await pool.query(
    `SELECT d.id, d.name, d.veg_type, d.jain_friendly,
            d.spice_level, d.allergens, d.price,
            d.prep_minutes, d.rating
     FROM dishes d
     WHERE d.restaurant_id = $1
       AND (
         ($2 = 'veg' AND d.veg_type = 'veg')
         OR ($2 = 'jain' AND d.jain_friendly = TRUE)
         OR ($2 = 'eggetarian' AND d.veg_type IN ('veg','egg'))
         OR ($2 = 'nonveg')
       )
       AND NOT (d.allergens && $3::TEXT[])
     ORDER BY d.rating DESC`,
    [restaurantId, user.dietary, user.allergens || []]
  );

  return {
    restaurant: restaurant.rows[0],
    dishes: result.rows
  };
}
