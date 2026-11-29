
import { Router } from "express";
import {
  createOrder,
  createBulkOrder,
  getMyOrders,
  cancelOrder,
  getVendorOrders,
  updateOrderStatus,
} from "../controllers/order.controller.js";
import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";
import { validate } from "../middlewares/validate.js";
import Joi from "joi";
import {
  orderSchema,
  bulkOrderSchema,
} from "../utils/validationSchemas.js";

const router = Router();

const orderStatusSchema = Joi.object({
  status: Joi.string().valid("accepted", "rejected").required(),
});

router.post(
  "/bulk",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  validate(bulkOrderSchema),
  createBulkOrder
);

router.post(
  "/",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  validate(orderSchema),
  createOrder
);

router.get(
  "/customer",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  getMyOrders
);

router.patch(
  "/:id/cancel",
  verifyJWT,
  checkBlocked,
  verifyRole("customer"),
  cancelOrder
);

router.get(
  "/vendor",
  verifyJWT,
  checkBlocked,
  verifyRole("vendor"),
  getVendorOrders
);

router.patch(
  "/:id/status",
  verifyJWT,
  checkBlocked,
  verifyRole("vendor"),
  validate(orderStatusSchema),
  updateOrderStatus
);

export default router;
