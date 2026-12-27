import crypto from "node:crypto";
import bcrypt from "bcrypt";
import pool from "../database/db.js";

const TOKEN_EXPIRY_HOURS = 6;

function generateToken() {
    return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

async function issueToken(client, userId) {
    const token = generateToken();
    const tokenHash = hashToken(token);

    const expiresAt = new Date(
        Date.now() + TOKEN_EXPIRY_HOURS * 60 * 60 * 1000
    );

    await client.query(
        `INSERT INTO auth_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, tokenHash, expiresAt]
    );

    return { token, expiresAt };
}

export async function signup(data) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const email = data.email.trim().toLowerCase();
        const passwordHash = await bcrypt.hash(data.password, 12);

        const result = await client.query(
            `INSERT INTO users
             (email, password_hash, name, address, city,
              dietary, allergens, default_budget)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             RETURNING id, email, name, city, dietary`,
            [
                email,
                passwordHash,
                data.name,
                data.address || null,
                data.city,
                data.dietary,
                data.allergens || [],
                data.default_budget ?? 500
            ]
        );

        const user = result.rows[0];
        const auth = await issueToken(client, user.id);

        await client.query("COMMIT");

        return { user, ...auth };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export async function login(email, password) {
    const result = await pool.query(
        `SELECT * FROM users
         WHERE LOWER(email) = LOWER($1)
         AND deleted_at IS NULL`,
        [email.trim()]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return null;
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const auth = await issueToken(client, user.id);

        await client.query("COMMIT");

        delete user.password_hash;

        return { user, ...auth };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export async function createEvalUser(profile) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const uniqueEmail =
            `eval_${crypto.randomUUID()}@twiggy.local`;

        const passwordHash = await bcrypt.hash(
            crypto.randomBytes(32).toString("hex"),
            12
        );

        const result = await client.query(
            `INSERT INTO users
             (email, password_hash, name, address, city, dietary,
              allergens, default_budget)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             RETURNING id`,
            [
                uniqueEmail,
                passwordHash,
                "Evaluation User",
                `Evaluation address, ${profile.city}`,
                profile.city,
                profile.diet,
                profile.allergens,
                profile.budget
            ]
        );

        const auth = await issueToken(client, result.rows[0].id);

        await client.query("COMMIT");

        return auth.token;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export async function revokeToken(token) {
    await pool.query(
        "DELETE FROM auth_tokens WHERE token_hash = $1",
        [hashToken(token)]
    );
}

export { hashToken };
