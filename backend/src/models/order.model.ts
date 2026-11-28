import mongoose, { type Document, type Model, Schema, type Types } from "mongoose";

export const DELIVERY_METHODS = ["standard"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export const PAYMENT_METHODS = [
  "upi",
  "credit_card",
  "debit_card",
  "card",
  "netbanking",
  "cod",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ORDER_STATUSES = [
  "pending_payment",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_EMAIL_STATUSES = [
  "pending",
  "sending",
  "sent",
  "failed",
] as const;
export type OrderEmailStatus = (typeof ORDER_EMAIL_STATUSES)[number];

export interface OrderItemAttributes {
  product: Types.ObjectId;
  name: string;
  slug: string;
  image: string;
  color?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ShippingAddress {
  fullName: string;
  email: string;
  phone: string;
  houseApartment: string;
  streetArea: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface OrderAttributes {
  orderNumber: string;
  invoiceNumber?: string;
  invoiceGeneratedAt?: Date;
  user: Types.ObjectId;
  items: OrderItemAttributes[];
  shippingAddress: ShippingAddress;
  deliveryMethod: DeliveryMethod;
  estimatedDelivery: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  codPaymentCollectedAt?: Date;
  subtotal: number;
  shippingCharge: number;
  discount?: number;
  total: number;
  confirmationEmailStatus: OrderEmailStatus;
  confirmationEmailSentAt?: Date;
  confirmationEmailMessageId?: string;
  confirmationEmailError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderDocument extends OrderAttributes, Document {}

const orderItemSchema = new Schema<OrderItemAttributes>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    color: { type: String, trim: true },
    size: { type: String, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const shippingAddressSchema = new Schema<ShippingAddress>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    houseApartment: { type: String, required: true, trim: true },
    streetArea: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pinCode: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    invoiceNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    invoiceGeneratedAt: {
      type: Date,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (value: OrderItemAttributes[]) =>
          Array.isArray(value) && value.length > 0,
        message: "Order must contain at least one item",
      },
    },
    shippingAddress: {
      type: shippingAddressSchema,
      required: true,
    },
    deliveryMethod: {
      type: String,
      required: true,
      enum: DELIVERY_METHODS,
      default: "standard",
    },
    estimatedDelivery: {
      type: String,
      required: true,
      default: "3–5 business days",
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: PAYMENT_METHODS,
    },
    paymentStatus: {
      type: String,
      required: true,
      enum: PAYMENT_STATUSES,
      default: "pending",
    },
    orderStatus: {
      type: String,
      required: true,
      enum: ORDER_STATUSES,
      default: "pending_payment",
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    razorpaySignature: {
      type: String,
      select: false,
    },
    codPaymentCollectedAt: {
      type: Date,
    },
    subtotal: { type: Number, required: true, min: 0 },
    shippingCharge: { type: Number, required: true, min: 0 },
    discount: { type: Number, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    confirmationEmailStatus: {
      type: String,
      required: true,
      enum: ORDER_EMAIL_STATUSES,
      default: "pending",
    },
    confirmationEmailSentAt: { type: Date },
    confirmationEmailMessageId: { type: String, trim: true },
    confirmationEmailError: { type: String, trim: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.razorpaySignature;
        delete ret.__v;
        return ret;
      },
    },
  },
);

export const Order: Model<OrderDocument> =
  mongoose.models.Order ?? mongoose.model<OrderDocument>("Order", orderSchema);
