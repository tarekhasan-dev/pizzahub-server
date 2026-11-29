
import express from "express";
import { validate } from "../middlewares/validate.js";
import { signupSchema } from "../utils/validationSchemas.js";

const router = express.Router();

router.post(
  "/validate-signup",
  validate(signupSchema),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Signup information is valid.",
    });
  }
);

export default router;
