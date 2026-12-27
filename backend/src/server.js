import express from "express";
import dotenv from "dotenv";
import authRoutes, {evalRouter} from "./routes/auth.js";
import restaurantRoutes from "./routes/restaurant.js";
import cartRoutes from "./routes/cart.js";
import orderRoutes from "./routes/orders.js";
import { startOrderSimulator } from "./services/orderSimulator.js";
import mcpRouter from "./mcp/mcpRouter.js";
import genieRouter from "./routes/genie.js";

import cors from "cors";

dotenv.config();

const app  = express();

app.use(express.json());

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));


app.get("/health",(req,res)=>{
       res.status(200).json({
              status: "success",
              message: "Twiggy backend - Running!"
       });
})

app.use("/api/auth", authRoutes);
app.use("/api/eval", evalRouter);

app.use("/api/restaurants",restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);

app.use("/mcp", mcpRouter);
app.use("/api/genie", genieRouter);

const PORT = process.env.PORT || 5000;

startOrderSimulator();

app.listen(PORT, ()=>{
       console.log(`Server running on port ${PORT}`);
})