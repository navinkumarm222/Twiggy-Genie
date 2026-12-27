
import express from "express";
import {
    signup,
    login,
    revokeToken,
    createEvalUser
} from "../services/authService.js";

import authenticate from "../middleware/authenticate.js";

const router = express.Router();
const evalRouter = express.Router();

const validDiets = ["veg", "jain", "eggetarian", "nonveg"];

router.post("/signup", async (req, res) => {
    try {
        const {
            email, password, name, city,
            dietary, allergens = [], address,
            default_budget = 500
        } = req.body;

        if (!email || !password || !name || !city || !dietary) {
            return res.status(400).json({
                error: "Missing required fields"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: "Short password (len<8): Choose a longer one!"
            });
        }
        if (!validDiets.includes(dietary)) {
            return res.status(400).json({
                error: "Invalid dietary preference"
            });
        }

        if (!Array.isArray(allergens) ||
            !Number.isFinite(Number(default_budget)) ||
            Number(default_budget) < 0) {
            return res.status(400).json({
                error: "Invalid allergens or budget"
            });
        }

        const result = await signup({
            email, password, name, city,
            dietary, allergens, address, default_budget
        });

        res.status(201).json(result);

    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                error: "Email already registered"
            });
        }

        console.error(error);
        res.status(500).json({ error: "Signup failed" });
    }
});

router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: "Email and password required"
            });
        }

        const result = await login(email, password);

        if (!result) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        res.json(result);

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Login failed" });
    }
});

router.post("/logout", authenticate, async (req, res) => {
    try {
        const token = req.headers.authorization.slice(7).trim();

        await revokeToken(token);

        res.json({ message: "Logged out successfully" });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Logout failed" });
    }
});

evalRouter.post("/token", async (req, res) => {
    try {
        const { diet, allergens, city, budget } = req.body;

        if (
            !validDiets.includes(diet) ||
            !Array.isArray(allergens) ||
            !city ||
            !Number.isFinite(budget) ||
            budget < 0
        ) {
            return res.status(400).json({
                error: "Invalid evaluation profile"
            });
        }

        const token = await createEvalUser({
            diet, allergens, city, budget
        });

        res.status(201).json({ token });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Evaluation token creation failed"
        });
    }
});

export {evalRouter};
export default router;
