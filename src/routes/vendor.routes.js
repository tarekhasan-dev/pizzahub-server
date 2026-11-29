import { Router } from "express";
import {
  createMenuItem,
  getMyMenuItems,
  updateMenuItem,
  deleteMenuItem,
} from "../controllers/vendor.controller.js";

import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";
import { validate } from "../middlewares/validate.js";
import {
  menuItemSchema,
  menuItemUpdateSchema,
} from "../utils/validationSchemas.js";
import { uploadMenuImages } from "../middlewares/uploadMenuImages.js";

const router = Router();

router.use(verifyJWT, checkBlocked, verifyRole("vendor"));

router.post(
  "/menu",
  uploadMenuImages.array("images", 5),
  validate(menuItemSchema),
  createMenuItem
);

router.get("/menu", getMyMenuItems);

router.patch(
  "/menu/:id",
  uploadMenuImages.array("images", 5),
  validate(menuItemUpdateSchema),
  updateMenuItem
);

router.delete("/menu/:id", deleteMenuItem);

export default router;