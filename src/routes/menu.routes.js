import { Router } from "express";
import {
  getMenuItems,
  getMenuItemById,
} from "../controllers/menu.controller.js";

const router = Router();

router.get("/", getMenuItems);
router.get("/:id", getMenuItemById);

export default router;