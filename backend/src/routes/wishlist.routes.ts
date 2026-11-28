import { Router } from "express";
import {
  addToWishlistHandler,
  getWishlistHandler,
  removeFromWishlistHandler,
} from "../controllers/wishlist.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.js";
import {
  addToWishlistBodySchema,
  wishlistProductParamsSchema,
} from "../validators/wishlist.validator.js";

const router = Router();

router.use(authenticate, authorize("customer"));

router.get("/", getWishlistHandler);
router.post("/", validate({ body: addToWishlistBodySchema }), addToWishlistHandler);
router.delete(
  "/:productId",
  validate({ params: wishlistProductParamsSchema }),
  removeFromWishlistHandler,
);

export default router;
