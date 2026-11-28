import type { ProductImage } from "./product";

export interface CartProductSummary {
  _id: string;
  name: string;
  slug: string;
  category: string;
  brand?: string;
  images: ProductImage[];
  price: number;
  discountPrice?: number;
  stock: number;
  isActive: boolean;
}

export interface CartItem {
  id: string;
  product: CartProductSummary | null;
  color?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  priceSnapshot: number;
  isAvailable: boolean;
}

export interface CartData {
  items: CartItem[];
  subtotal: number;
  total: number;
  itemCount: number;
}

export interface CartResponse {
  success: boolean;
  data: CartData;
}
