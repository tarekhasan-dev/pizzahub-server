
import { Router } from "express";
import { createCheckoutSession } from "../controllers/payment.controller.js";
import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";
import { validate } from "../middlewares/validate.js";
import { subscriptionSchema } from "../utils/validationSchemas.js";

const router = Router();

router.post(
  "/checkout",
  verifyJWT,
  checkBlocked,
  verifyRole("vendor"),
  validate(subscriptionSchema),
  createCheckoutSession
);

export default router;
