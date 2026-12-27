import pool from "../database/db.js";

export function startOrderSimulator() {
  console.log("Order status simulator started");

  setInterval(async () => {
    try {
      await pool.query(`
        UPDATE orders
        SET status = CASE
          WHEN NOW() - created_at >= INTERVAL '90 seconds'
            THEN 'DELIVERED'
          WHEN NOW() - created_at >= INTERVAL '60 seconds'
            THEN 'OUT_FOR_DELIVERY'
          WHEN NOW() - created_at >= INTERVAL '35 seconds'
            THEN 'PREPARING'
          WHEN NOW() - created_at >= INTERVAL '10 seconds'
            THEN 'ACCEPTED'
          ELSE status
        END,
        updated_at = NOW()
        WHERE status IN (
          'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY'
        )
      `);
    } catch (error) {
      console.error("Order simulator error:", error);
    }
  }, 10000);
}
