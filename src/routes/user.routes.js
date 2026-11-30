
import { Router } from "express";
import {
  getAllUsers,
  getUserById,
} from "../controllers/user.controller.js";
import { verifyJWT } from "../middlewares/verifyJWT.js";
import { checkBlocked } from "../middlewares/checkBlocked.js";
import { verifyRole } from "../middlewares/verifyRole.js";

const router = Router();

router.use(verifyJWT, checkBlocked, verifyRole("admin"));

router.get("/", getAllUsers);
router.get("/:id", getUserById);

export default router;
