import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler.js";
import {
  createCustomerOrder,
  getCheckoutSummary,
  getCustomerOrderById,
  getOrderInvoiceForCustomer,
  listCustomerOrders,
  markCodOrderPaid,
  processRazorpayWebhook,
  verifyRazorpayPayment,
} from "../services/order.service.js";
import type {
  CreateOrderInput,
  VerifyPaymentInput,
} from "../validators/order.validator.js";

function requireUserId(req: Request): string {
  if (!req.user?.id) {
    throw new AppError("Authentication required", 401);
  }
  return req.user.id;
}

export async function getCheckoutSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const summary = await getCheckoutSummary(requireUserId(req));
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
}

export async function createOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await createCustomerOrder(
      requireUserId(req),
      req.body as CreateOrderInput,
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function verifyPaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const order = await verifyRazorpayPayment(
      requireUserId(req),
      req.body as VerifyPaymentInput,
    );
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}

export async function getOrderByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const order = await getCustomerOrderById(
      requireUserId(req),
      String(req.params.id),
    );
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}

export async function listOrdersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const orders = await listCustomerOrders(requireUserId(req));
    res.status(200).json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
}

export async function downloadOrderInvoiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { buffer, filename } = await getOrderInvoiceForCustomer(
      requireUserId(req),
      String(req.params.id),
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function markCodOrderPaidHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const order = await markCodOrderPaid(String(req.params.id));
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}

export async function razorpayWebhookHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError("Expected raw webhook payload", 400);
    }
    const signature = req.headers["x-razorpay-signature"];
    const result = await processRazorpayWebhook(
      req.body,
      typeof signature === "string" ? signature : undefined,
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
