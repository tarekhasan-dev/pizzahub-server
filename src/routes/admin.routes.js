
import { Router } from "express";
import {
  getAllMenuItems,
  updateMenuItemStatus,
  deleteMenuItem,
} from "../controllers/admin.controller.js";
import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";

const router = Router();

router.use(verifyJWT, checkBlocked, verifyRole("admin"));

router.get("/menu", getAllMenuItems);
router.patch("/menu/:id/status", updateMenuItemStatus);
router.delete("/menu/:id", deleteMenuItem);

export default router;
