import pool from "./db.js"

import { readFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";

// Read CSV files
async function readCSV(filename) {
    const content = await readFile(filename, "utf8");

    return parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true
    });
}

// Convert string to boolean safely
function parseBoolean(value, field) {
    if (value.toLowerCase() === "true") return true;
    if (value.toLowerCase() === "false") return false;

    throw new Error(`Invalid boolean in ${field}: ${value}`);
}

// Convert string to number safely
function parseNumber(value, field) {
    const number = Number(value);

    if (value === "" || !Number.isFinite(number)) {
        throw new Error(`Invalid number in ${field}: ${value}`);
    }

    return number;
}





async function insertBatch(client, table, columns, rows) {
    const batchSize = 500;

    // Dataset records are inserted in batches
    for (let start = 0; start < rows.length; start += batchSize) {

        const batch = rows.slice(start, start + batchSize);

        // Generate SQL placeholders: ($1, $2...), ($N, ...)
        const placeholders = batch.map((_, rowIndex) => {
            const values = columns.map((_, colIndex) => {
                const position = rowIndex * columns.length + colIndex + 1;
                return `$${position}`;
            });

            return `(${values.join(", ")})`;
        }).join(", ");

        // Flatten objects into PostgreSQL parameter values
        const values = batch.flatMap(row =>
            columns.map(column => row[column])
        );

        // Update existing records if their IDs already exist
        const updates = columns
            .filter(column => column !== "id")
            .map(column => `${column} = EXCLUDED.${column}`)
            .join(", ");

        const query = `
            INSERT INTO ${table} (${columns.join(", ")})
            VALUES ${placeholders}
            ON CONFLICT (id)
            DO UPDATE SET ${updates}
        `;

        await client.query(query, values);
    }
}





// Main seeding function
async function seed() {
    const restaurantsRaw = await readCSV(
        new URL("../../data/restaurants.csv", import.meta.url)
    );

    const dishesRaw = await readCSV(
        new URL("../../data/dishes.csv", import.meta.url)
    );

    // Normalize restaurant data
    const restaurants = restaurantsRaw.map(r => ({
        ...r,
        lat: parseNumber(r.lat, "lat"),
        lng: parseNumber(r.lng, "lng"),
        rating: parseNumber(r.rating, "restaurant rating"),
        price_band: parseNumber(r.price_band, "price_band"),
        is_open: parseBoolean(r.is_open, "is_open")
    }));

    // Normalize dish data
    const dishes = dishesRaw.map(d => ({
        ...d,
        jain_friendly: parseBoolean(
            d.jain_friendly,
            "jain_friendly"
        ),
        spice_level: parseNumber(d.spice_level, "spice_level"),
        allergens: d.allergens
            ? d.allergens.split(";").map(a => a.trim()).filter(Boolean)
            : [],
        price: parseNumber(d.price, "price"),
        prep_minutes: parseNumber(d.prep_minutes, "prep_minutes"),
        rating: parseNumber(d.rating, "dish rating")
    }));

    // Basic validation
    if (restaurants.length !== 120) {
        throw new Error(`Expected 120 restaurants, got ${restaurants.length}`);
    }

    if (dishes.length !== 3000) {
        throw new Error(`Expected 3000 dishes, got ${dishes.length}`);
    }

    const restaurantIds = new Set(restaurants.map(r => r.id));

    if (restaurantIds.size !== restaurants.length) {
        throw new Error("Duplicate restaurant IDs found!");
    }

    const dishIds = new Set(dishes.map(d => d.id));

    if (dishIds.size !== dishes.length) {
        throw new Error("Duplicate dish IDs found!");
    }

    for (const dish of dishes) {
        if (!restaurantIds.has(dish.restaurant_id)) {
            throw new Error(
                `Dish ${dish.id} references missing restaurant ${dish.restaurant_id}`
            );
        }
    }

    console.log("Dataset parsed and validated successfully!");
    console.log("Restaurants:", restaurants.length);
    console.log("Dishes:", dishes.length);
    console.log("Sample restaurant:", restaurants[0]);
    console.log("Sample dish:", dishes[0]);


    // Post-validation --> (Insertion)
    const client = await pool.connect();
    try{
       await client.query("BEGIN");

       await insertBatch(
              client,
              "restaurants",
              [
                     "id", "name", "city", "cuisine", "description",
                     "lat", "lng", "rating", "open_hours", "is_open",
                     "price_band"
              ],
              restaurants
       );

       console.log("Restaurants inserted/updated.");

       await insertBatch(
              client,
              "dishes",
              [
              "id", "restaurant_id", "name", "veg_type",
              "jain_friendly", "spice_level", "allergens",
              "price", "prep_minutes", "rating"
              ],
              dishes
       );

       console.log("Dishes inserted/updated.");

       await client.query("COMMIT");

       console.log("Database seeding completed!");

    } catch(error){
       await client.query("ROLLBACK");
              
       console.error("Seeding failed. Transaction rolled back:", error);

       throw error;
    
    } finally {
       client.release();
    }

}

seed()
  .catch(error => {
       console.error("Seeding failed:", error);
       process.exitCode = 1;
  })
  .finally(async () => {
       await pool.end();
  });




