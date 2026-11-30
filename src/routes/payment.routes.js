
import { Router } from "express";
import {
  createCheckoutSession,
  createOrderCheckoutSession,
  getMyPaymentHistory,
  getMyPendingPayments,
} from "../controllers/payment.controller.js";
import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";
import { validate } from "../middlewares/validate.js";
import {
  subscriptionSchema,
  customerCheckoutSchema,
} from "../utils/validationSchemas.js";

const router = Router();

router.post(
  "/checkout",
  verifyJWT,
  checkBlocked,
  verifyRole("vendor"),
  validate(subscriptionSchema),
  createCheckoutSession
);

router.post(
  "/order-checkout",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  validate(customerCheckoutSchema),
  createOrderCheckoutSession
);

router.get(
  "/history",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  getMyPaymentHistory
);

router.get(
  "/pending",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  getMyPendingPayments
);

export default router;
