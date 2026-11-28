import crypto from "node:crypto";
import Razorpay from "razorpay";
import type { Types } from "mongoose";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { Cart } from "../models/cart.model.js";
import {
  Order,
  type OrderDocument,
  type OrderItemAttributes,
  type ShippingAddress,
} from "../models/order.model.js";
import { Product } from "../models/product.model.js";
import { User } from "../models/user.model.js";
import { getCustomerCart, type CartSummaryResponse } from "./cart.service.js";
import { sendOrderConfirmationEmailForOrder } from "./email.service.js";
import {
  ensureOrderInvoiceNumber,
  generateOrderInvoicePdf,
} from "./invoice.service.js";
import type {
  CreateOrderInput,
  VerifyPaymentInput,
} from "../validators/order.validator.js";

const FREE_SHIPPING_THRESHOLD_INR = 5000;
const STANDARD_SHIPPING_CHARGE_INR = 250;
const STANDARD_DELIVERY_ESTIMATE = "3–5 business days";

export interface CheckoutSummaryResponse {
  cart: CartSummaryResponse;
  subtotal: number;
  shippingCharge: number;
  freeShippingThreshold: number;
  total: number;
  deliveryMethod: {
    id: "standard";
    label: string;
    estimatedDelivery: string;
    charge: number;
  };
  savedAddress: ShippingAddress | null;
}

export interface CreateOrderResult {
  order: OrderDocument;
  razorpay?: {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
  };
}

function calculateShippingCharge(subtotal: number): number {
  if (subtotal <= 0 || subtotal >= FREE_SHIPPING_THRESHOLD_INR) {
    return 0;
  }
  return STANDARD_SHIPPING_CHARGE_INR;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ATL-${datePart}-${randomPart}`;
}

function getRazorpayClient(): { client: Razorpay; keyId: string; keySecret: string } {
  const { keyId, keySecret } = env.razorpay;
  if (!keyId || !keySecret) {
    throw new AppError(
      "Online payment is not configured on the server yet. Please configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET or select Cash on Delivery.",
      503,
    );
  }

  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
  };
}

async function decrementStockAtomically(
  items: Array<{ product: Types.ObjectId; name: string; quantity: number }>,
): Promise<void> {
  const decremented: Array<{ productId: Types.ObjectId; quantity: number }> = [];

  try {
    for (const item of items) {
      const updated = await Product.findOneAndUpdate(
        {
          _id: item.product,
          isActive: true,
          stock: { $gte: item.quantity },
        },
        { $inc: { stock: -item.quantity } },
        { returnDocument: "after" },
      ).exec();

      if (!updated) {
        throw new AppError(
          `Insufficient stock for "${item.name}". Please review your shopping bag.`,
          400,
        );
      }

      decremented.push({ productId: item.product, quantity: item.quantity });
    }
  } catch (error) {
    // Roll back any previously decremented items in this order
    await Promise.all(
      decremented.map((entry) =>
        Product.updateOne(
          { _id: entry.productId },
          { $inc: { stock: entry.quantity } },
        ).exec(),
      ),
    ).catch((rollbackErr) => {
      console.error("Stock rollback error:", rollbackErr);
    });
    throw error;
  }
}

async function buildValidatedOrderItems(userId: string): Promise<{
  items: OrderItemAttributes[];
  subtotal: number;
}> {
  const cart = await Cart.findOne({ user: userId }).exec();
  if (!cart || cart.items.length === 0) {
    throw new AppError("Your shopping bag is empty", 400);
  }

  const productIds = cart.items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds } }).exec();
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  let subtotal = 0;
  const orderItems: OrderItemAttributes[] = [];

  for (const cartItem of cart.items) {
    const product = productMap.get(String(cartItem.product));
    if (!product || !product.isActive) {
      throw new AppError(
        "One or more items in your bag are no longer available.",
        400,
      );
    }

    if (product.stock < cartItem.quantity) {
      throw new AppError(
        `Insufficient stock for "${product.name}". Only ${product.stock} left.`,
        400,
      );
    }

    const unitPrice =
      product.discountPrice !== undefined && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;
    const lineTotal = Number((unitPrice * cartItem.quantity).toFixed(2));
    subtotal += lineTotal;

    const matchingColorImage = cartItem.color
      ? product.images.find(
          (img) =>
            img.color?.trim().toLowerCase() === cartItem.color!.trim().toLowerCase(),
        )
      : undefined;

    const image =
      matchingColorImage?.secure_url ?? product.images[0]?.secure_url ?? "";

    orderItems.push({
      product: product._id as Types.ObjectId,
      name: product.name,
      slug: product.slug,
      image,
      color: cartItem.color,
      size: cartItem.size,
      quantity: cartItem.quantity,
      unitPrice,
      lineTotal,
    });
  }

  return {
    items: orderItems,
    subtotal: Number(subtotal.toFixed(2)),
  };
}

export async function getCheckoutSummary(
  userId: string,
): Promise<CheckoutSummaryResponse> {
  const [cart, user] = await Promise.all([
    getCustomerCart(userId),
    User.findById(userId).select("defaultShippingAddress").exec(),
  ]);

  const shippingCharge = calculateShippingCharge(cart.subtotal);
  const total = Number((cart.subtotal + shippingCharge).toFixed(2));

  return {
    cart,
    subtotal: cart.subtotal,
    shippingCharge,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD_INR,
    total,
    deliveryMethod: {
      id: "standard",
      label: "Standard Insured Delivery",
      estimatedDelivery: STANDARD_DELIVERY_ESTIMATE,
      charge: shippingCharge,
    },
    savedAddress: user?.defaultShippingAddress ?? null,
  };
}

export async function createCustomerOrder(
  userId: string,
  input: CreateOrderInput,
): Promise<CreateOrderResult> {
  const { items, subtotal } = await buildValidatedOrderItems(userId);
  const shippingCharge = calculateShippingCharge(subtotal);
  const total = Number((subtotal + shippingCharge).toFixed(2));
  const orderNumber = generateOrderNumber();

  if (input.saveAddress) {
    await User.updateOne(
      { _id: userId },
      { $set: { defaultShippingAddress: input.shippingAddress } },
    ).exec();
  }

  if (input.paymentMethod === "cod") {
    await decrementStockAtomically(
      items.map((item) => ({
        product: item.product,
        name: item.name,
        quantity: item.quantity,
      })),
    );

    const order = await Order.create({
      orderNumber,
      user: userId,
      items,
      shippingAddress: input.shippingAddress,
      deliveryMethod: input.deliveryMethod,
      estimatedDelivery: STANDARD_DELIVERY_ESTIMATE,
      paymentMethod: "cod",
      paymentStatus: "pending",
      orderStatus: "confirmed",
      subtotal,
      shippingCharge,
      total,
    });

    await Cart.updateOne({ user: userId }, { $set: { items: [] } }).exec();

    const confirmedOrder = await ensureOrderInvoiceNumber(order);
    await sendOrderConfirmationEmailForOrder(String(confirmedOrder._id));
    return { order: confirmedOrder };
  }

  // Online payment via Razorpay (UPI / Credit Card / Debit Card / Net Banking)
  const { client, keyId } = getRazorpayClient();
  const amountInPaise = Math.round(total * 100);

  const razorpayOrder = await client.orders.create({
    amount: amountInPaise,
    currency: "INR",
    receipt: orderNumber,
  });

  const order = await Order.create({
    orderNumber,
    user: userId,
    items,
    shippingAddress: input.shippingAddress,
    deliveryMethod: input.deliveryMethod,
    estimatedDelivery: STANDARD_DELIVERY_ESTIMATE,
    paymentMethod: input.paymentMethod,
    paymentStatus: "pending",
    orderStatus: "pending_payment",
    razorpayOrderId: razorpayOrder.id,
    subtotal,
    shippingCharge,
    total,
  });

  return {
    order,
    razorpay: {
      orderId: razorpayOrder.id,
      amount: Number(razorpayOrder.amount),
      currency: razorpayOrder.currency,
      keyId,
    },
  };
}

export async function verifyRazorpayPayment(
  userId: string,
  input: VerifyPaymentInput,
): Promise<OrderDocument> {
  const { keySecret } = getRazorpayClient();

  const order = await Order.findOne({ _id: input.orderId, user: userId }).exec();
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (order.paymentStatus === "paid") {
    return order;
  }

  if (order.razorpayOrderId !== input.razorpayOrderId) {
    throw new AppError("Razorpay order mismatch", 400);
  }

  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest("hex");

  const actualBuf = Buffer.from(input.razorpaySignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");

  const isSignatureValid =
    actualBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!isSignatureValid) {
    order.paymentStatus = "failed";
    await order.save();
    throw new AppError("Payment signature verification failed", 400);
  }

  await decrementStockAtomically(
    order.items.map((item) => ({
      product: item.product,
      name: item.name,
      quantity: item.quantity,
    })),
  );

  order.paymentStatus = "paid";
  order.orderStatus = "confirmed";
  order.razorpayPaymentId = input.razorpayPaymentId;
  order.razorpaySignature = input.razorpaySignature;
  await order.save();

  await Cart.updateOne({ user: userId }, { $set: { items: [] } }).exec();

  const confirmedOrder = await ensureOrderInvoiceNumber(order);
  await sendOrderConfirmationEmailForOrder(String(confirmedOrder._id));
  return confirmedOrder;
}

export async function processRazorpayWebhook(
  rawBody: Buffer,
  signature: string | undefined,
): Promise<{ processed: boolean; event?: string }> {
  const webhookSecret = env.razorpay.webhookSecret;
  if (!webhookSecret) {
    throw new AppError("Razorpay webhook secret is not configured", 503);
  }

  if (!signature) {
    throw new AppError("Missing x-razorpay-signature header", 400);
  }

  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const actualBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");

  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    throw new AppError("Invalid Razorpay webhook signature", 400);
  }

  const payload = JSON.parse(rawBody.toString("utf8")) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
        };
      };
      order?: {
        entity?: {
          id?: string;
        };
      };
    };
  };

  const event = payload.event ?? "";
  const razorpayOrderId =
    payload.payload?.payment?.entity?.order_id ??
    payload.payload?.order?.entity?.id;
  const razorpayPaymentId = payload.payload?.payment?.entity?.id;

  if (!razorpayOrderId) {
    return { processed: false, event };
  }

  const order = await Order.findOne({ razorpayOrderId }).exec();
  if (!order) {
    return { processed: false, event };
  }

  if (event === "payment.captured" || event === "order.paid") {
    // Idempotent check: already confirmed/paid
    if (order.paymentStatus === "paid" && order.orderStatus === "confirmed") {
      return { processed: true, event };
    }

    await decrementStockAtomically(
      order.items.map((item) => ({
        product: item.product,
        name: item.name,
        quantity: item.quantity,
      })),
    );

    order.paymentStatus = "paid";
    order.orderStatus = "confirmed";
    if (razorpayPaymentId) {
      order.razorpayPaymentId = razorpayPaymentId;
    }
    await order.save();

    await Cart.updateOne({ user: order.user }, { $set: { items: [] } }).exec();
    await ensureOrderInvoiceNumber(order);
    await sendOrderConfirmationEmailForOrder(String(order._id));

    return { processed: true, event };
  }

  if (event === "payment.failed" && order.paymentStatus === "pending") {
    order.paymentStatus = "failed";
    await order.save();
    return { processed: true, event };
  }

  return { processed: false, event };
}

export async function markCodOrderPaid(orderId: string): Promise<OrderDocument> {
  const order = await Order.findById(orderId).exec();
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (order.paymentMethod !== "cod") {
    throw new AppError("Only Cash on Delivery orders can be marked collected here", 400);
  }

  if (order.paymentStatus === "paid") {
    return order;
  }

  order.paymentStatus = "paid";
  order.codPaymentCollectedAt = new Date();
  await order.save();

  return order;
}

export async function getOrderInvoiceForCustomer(
  userId: string,
  orderId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const order = await Order.findOne({ _id: orderId, user: userId }).exec();
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (order.orderStatus !== "confirmed") {
    throw new AppError("Invoice is available only for confirmed orders", 400);
  }

  const { buffer, filename } = await generateOrderInvoicePdf(order);
  return { buffer, filename };
}

export async function getCustomerOrderById(
  userId: string,
  orderId: string,
): Promise<OrderDocument> {
  const order = await Order.findOne({ _id: orderId, user: userId }).exec();
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  return order;
}

export async function listCustomerOrders(
  userId: string,
): Promise<OrderDocument[]> {
  return Order.find({ user: userId }).sort({ createdAt: -1 }).exec();
}
