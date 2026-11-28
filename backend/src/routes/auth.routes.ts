import { Router } from "express";
import { loginHandler, meHandler, registerHandler } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.js";
import { loginBodySchema, registerBodySchema } from "../validators/auth.validator.js";

const router = Router();

router.post("/register", validate({ body: registerBodySchema }), registerHandler);
router.post("/login", validate({ body: loginBodySchema }), loginHandler);
router.get("/me", authenticate, meHandler);

export default router;
