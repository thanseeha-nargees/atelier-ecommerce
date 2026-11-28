export const PRODUCT_CATEGORIES = [
  "Clothing",
  "Watches",
  "Footwear",
  "Home & Living",
  "Beauty Products",
  "Bags",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export type ProductSortOption = "newest" | "price_asc" | "price_desc";

export interface ProductImage {
  secure_url: string;
  public_id: string;
  alt: string;
  color?: string;
}

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductSizeChart {
  unit?: string;
  headers: string[];
  rows: Array<Record<string, string | number>>;
}

export interface Product {
  _id: string;
  name: string;
  slug: string;
  description: string;
  category: ProductCategory;
  brand?: string;
  images: ProductImage[];
  price: number;
  discountPrice?: number;
  colors: ProductColor[];
  sizes: string[];
  sizeChart?: ProductSizeChart;
  specifications?: Record<string, string | number | boolean>;
  stock: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProductListResponse {
  success: boolean;
  data: Product[];
  pagination: PaginationMeta;
}

export interface ProductDetailResponse {
  success: boolean;
  data: Product;
}
