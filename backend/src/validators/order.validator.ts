import { z } from "zod";
import { DELIVERY_METHODS, PAYMENT_METHODS } from "../models/order.model.js";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const indianPhoneRegex = /^(\+91[\-\s]?)?[6-9]\d{9}$/;
const indianPinRegex = /^\d{6}$/;

export const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(indianPhoneRegex, "Enter a valid 10-digit Indian mobile number"),
  houseApartment: z
    .string()
    .trim()
    .min(1, "House / Apartment details are required")
    .max(200),
  streetArea: z
    .string()
    .trim()
    .min(1, "Street / Area details are required")
    .max(200),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z.string().trim().min(2, "State is required").max(100),
  pinCode: z
    .string()
    .trim()
    .regex(indianPinRegex, "Enter a valid 6-digit PIN code"),
});

export const createOrderBodySchema = z.object({
  shippingAddress: shippingAddressSchema,
  deliveryMethod: z.enum(DELIVERY_METHODS).default("standard"),
  paymentMethod: z.enum(PAYMENT_METHODS),
  saveAddress: z.boolean().optional().default(false),
});

export const verifyPaymentBodySchema = z.object({
  orderId: z.string().regex(objectIdRegex, "Invalid order ID"),
  razorpayOrderId: z.string().trim().min(1, "Razorpay order ID is required"),
  razorpayPaymentId: z.string().trim().min(1, "Razorpay payment ID is required"),
  razorpaySignature: z.string().trim().min(1, "Razorpay signature is required"),
});

export const orderIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid order ID"),
});

export type CreateOrderInput = z.infer<typeof createOrderBodySchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentBodySchema>;
