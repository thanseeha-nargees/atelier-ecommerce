import mongoose, { type Document, type Model, Schema } from "mongoose";
import { cloudinaryImageFields, type CloudinaryImage } from "./schemas/image.schema.js";

export const PRODUCT_CATEGORIES = [
  "Clothing",
  "Watches",
  "Footwear",
  "Home & Living",
  "Beauty Products",
  "Bags",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface ProductImage extends CloudinaryImage {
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

export interface ProductAttributes {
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
  specifications: Record<string, string | number | boolean>;
  stock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductDocument extends ProductAttributes, Document {}

const productImageSchema = new Schema<ProductImage>(
  {
    ...cloudinaryImageFields,
    alt: {
      type: String,
      trim: true,
      default: "",
    },
    color: {
      type: String,
      trim: true,
    },
  },
  { _id: false },
);

const productColorSchema = new Schema<ProductColor>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    hex: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

const productSchema = new Schema<ProductDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: PRODUCT_CATEGORIES,
    },
    brand: {
      type: String,
      trim: true,
    },
    images: {
      type: [productImageSchema],
      required: true,
      validate: {
        validator: (value: ProductImage[]) => Array.isArray(value) && value.length > 0,
        message: "At least one product image is required",
      },
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    discountPrice: {
      type: Number,
      min: 0,
    },
    colors: {
      type: [productColorSchema],
      default: [],
    },
    sizes: {
      type: [String],
      default: [],
    },
    sizeChart: {
      type: Schema.Types.Mixed,
    },
    specifications: {
      type: Schema.Types.Mixed,
      default: {},
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

productSchema.index({ isActive: 1, category: 1, price: 1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ name: 1 });

export const Product: Model<ProductDocument> =
  mongoose.models.Product ?? mongoose.model<ProductDocument>("Product", productSchema);
