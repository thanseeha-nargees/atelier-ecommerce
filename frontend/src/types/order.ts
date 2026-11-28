import type { CartData } from "./cart";

export type DeliveryMethod = "standard";
export type PaymentMethod =
  | "upi"
  | "credit_card"
  | "debit_card"
  | "netbanking"
  | "cod";
export type PaymentStatus = "pending" | "paid" | "failed";
export type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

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

export interface OrderItem {
  product: string;
  name: string;
  slug: string;
  image: string;
  color?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  _id: string;
  orderNumber: string;
  invoiceNumber?: string;
  user: string;
  items: OrderItem[];
  shippingAddress: ShippingAddress;
  deliveryMethod: DeliveryMethod;
  estimatedDelivery: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  subtotal: number;
  shippingCharge: number;
  total: number;
  createdAt: string;
  updatedAt: string;
}

export interface CheckoutSummaryData {
  cart: CartData;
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

export interface CreateOrderPayload {
  shippingAddress: ShippingAddress;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  saveAddress: boolean;
}

export interface CreateOrderResponseData {
  order: Order;
  razorpay?: {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
  };
}

export interface VerifyPaymentPayload {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}
