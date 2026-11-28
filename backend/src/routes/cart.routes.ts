import { Router } from "express";
import {
  addToCartHandler,
  clearCartHandler,
  getCartHandler,
  removeCartItemHandler,
  updateCartItemHandler,
} from "../controllers/cart.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.js";
import {
  addToCartBodySchema,
  cartItemParamsSchema,
  updateCartItemBodySchema,
} from "../validators/cart.validator.js";

const router = Router();

router.use(authenticate, authorize("customer"));

router.get("/", getCartHandler);
router.post("/items", validate({ body: addToCartBodySchema }), addToCartHandler);
router.patch(
  "/items/:itemId",
  validate({ params: cartItemParamsSchema, body: updateCartItemBodySchema }),
  updateCartItemHandler,
);
router.delete(
  "/items/:itemId",
  validate({ params: cartItemParamsSchema }),
  removeCartItemHandler,
);
router.delete("/", clearCartHandler);

export default router;
