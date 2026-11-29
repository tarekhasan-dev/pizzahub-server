
import { Router } from "express";
import express from "express";
import { handleStripeWebhook } from "../controllers/webhook.controller.js";

const router = Router();

router.post(
  "/",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

export default router;
