import express from "express";
import dotenv from "dotenv";
import authRoutes, {evalRouter} from "./routes/auth.js";
import restaurantRoutes from "./routes/restaurant.js";
import cartRoutes from "./routes/cart.js";

dotenv.config();

const app  = express();

app.use(express.json());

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

const PORT = process.env.PORT || 5000;

app.listen(PORT, ()=>{
       console.log(`Server running on port ${PORT}`);
})