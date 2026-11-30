
import "dotenv/config";
import "./src/config/dns.js";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";

import { connectDB } from "./src/config/db.js";
import { auth } from "./src/config/auth.js";
import { errorHandler } from "./src/middlewares/errorHandler.js";

import authRoutes from "./src/routes/auth.routes.js";
import webhookRoutes from "./src/routes/webhook.routes.js";
import paymentRoutes from "./src/routes/payment.routes.js";
import menuRoutes from "./src/routes/menu.routes.js";
import vendorRoutes from "./src/routes/vendor.routes.js";
import adminRoutes from "./src/routes/admin.routes.js";
import userRoutes from "./src/routes/user.routes.js";
import orderRoutes from "./src/routes/order.routes.js";

import { getMenuLocations } from "./src/controllers/menu.controller.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

app.use("/api/webhooks/stripe", webhookRoutes);

app.use(express.json());

app.use("/api/auth", authRoutes);
app.all("/api/auth/{*any}", toNodeHandler(auth));

app.use("/api/payments", paymentRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/users", userRoutes);
app.use("/api/orders", orderRoutes);

app.get("/api/locations", getMenuLocations);

app.get("/", (req, res) => {
  res.json({
    message: "PizzaHub API is running",
  });
});

app.get("/api/health", async (req, res, next) => {
  try {
    await connectDB();

    res.json({
      status: "ok",
      database: "connected",
    });
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorHandler);

const port = process.env.PORT || 5000;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

export default app;
