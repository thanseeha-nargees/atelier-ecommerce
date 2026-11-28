import { Router } from "express";
import {
  createProductHandler,
  deleteProductHandler,
  getProductBySlugHandler,
  listProductsHandler,
  updateProductHandler,
} from "../controllers/product.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { uploadMultipleImages } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import {
  createProductBodySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  productSlugParamsSchema,
  updateProductBodySchema,
} from "../validators/product.validator.js";

const router = Router();

// Public storefront product routes (active products only)
router.get(
  "/",
  validate({ query: listProductsQuerySchema }),
  listProductsHandler,
);

router.get(
  "/:slug",
  validate({ params: productSlugParamsSchema }),
  getProductBySlugHandler,
);

// Protected admin-only product management routes
const managementRouter = Router();
managementRouter.use(authenticate, authorize("admin"));

managementRouter.post(
  "/",
  uploadMultipleImages("images", 8),
  validate({ body: createProductBodySchema }),
  createProductHandler,
);

managementRouter.patch(
  "/:id",
  uploadMultipleImages("images", 8),
  validate({ params: productIdParamsSchema, body: updateProductBodySchema }),
  updateProductHandler,
);

managementRouter.delete(
  "/:id",
  validate({ params: productIdParamsSchema }),
  deleteProductHandler,
);

router.use("/", managementRouter);

export default router;
