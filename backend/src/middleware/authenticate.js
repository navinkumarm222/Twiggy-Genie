import pool from "../database/db.js";
import { hashToken } from "../services/authService.js";

export default async function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader?.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "Missing bearer token"
            });
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            return res.status(401).json({
                error: "Invalid bearer token"
            });
        }

        const tokenHash = hashToken(token);

        const result = await pool.query(
            `SELECT u.id, u.email, u.name, u.address, u.city,
                    u.dietary, u.allergens, u.default_budget
             FROM auth_tokens t
             JOIN users u ON u.id = t.user_id
             WHERE t.token_hash = $1
               AND t.expires_at > NOW()
               AND u.deleted_at IS NULL`,
            [tokenHash]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "Invalid or expired token"
            });
        }

        req.user = result.rows[0];
        next();

    } catch (error) {
        console.error("Authentication error:", error);
        res.status(500).json({ error: "Authentication failed" });
    }
}
