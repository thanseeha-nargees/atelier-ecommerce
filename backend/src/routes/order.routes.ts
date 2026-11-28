import { Router } from "express";
import {
  createOrderHandler,
  downloadOrderInvoiceHandler,
  getCheckoutSummaryHandler,
  getOrderByIdHandler,
  listOrdersHandler,
  markCodOrderPaidHandler,
  verifyPaymentHandler,
} from "../controllers/order.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.js";
import {
  createOrderBodySchema,
  orderIdParamsSchema,
  verifyPaymentBodySchema,
} from "../validators/order.validator.js";

const router = Router();

// Customer order & checkout routes
const customerRouter = Router();
customerRouter.use(authenticate, authorize("customer"));

customerRouter.get("/checkout-summary", getCheckoutSummaryHandler);
customerRouter.get("/", listOrdersHandler);
customerRouter.get(
  "/:id",
  validate({ params: orderIdParamsSchema }),
  getOrderByIdHandler,
);
customerRouter.get(
  "/:id/invoice",
  validate({ params: orderIdParamsSchema }),
  downloadOrderInvoiceHandler,
);
customerRouter.post(
  "/",
  validate({ body: createOrderBodySchema }),
  createOrderHandler,
);
customerRouter.post(
  "/verify-payment",
  validate({ body: verifyPaymentBodySchema }),
  verifyPaymentHandler,
);

// Admin order fulfillment actions (COD collection)
const adminOrderRouter = Router();
adminOrderRouter.use(authenticate, authorize("admin"));

adminOrderRouter.patch(
  "/:id/cod-paid",
  validate({ params: orderIdParamsSchema }),
  markCodOrderPaidHandler,
);

router.use("/", customerRouter);
router.use("/", adminOrderRouter);

export default router;
