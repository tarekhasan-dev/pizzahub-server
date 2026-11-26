
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";

import { connectDB } from "./src/config/db.js";
import { auth } from "./src/config/auth.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

// Better Auth Handler
// Express 5-এর জন্য এই Route Syntax ব্যবহার করছি
app.all("/api/auth/{*any}", toNodeHandler(auth));

// Webhook Route ভবিষ্যতে express.json() এর আগে যুক্ত হবে

app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "PizzaHub API is running" });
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

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.status || 500).json({
    message: err.message || "Server error",
  });
});

const port = process.env.PORT || 5000;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

export default app;
