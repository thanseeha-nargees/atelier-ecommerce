import { z } from "zod";
import { PRODUCT_CATEGORIES } from "../models/product.model.js";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const hexColorRegex = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

/**
 * Parses JSON-encoded strings sent via multipart/form-data fields.
 */
function parseJsonField<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed === "") return undefined;
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }
    return value;
  }, schema);
}

const booleanField = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return value;
}, z.boolean());

const optionalNumberField = z.preprocess((value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  return value;
}, z.coerce.number().min(0));

const colorSchema = z.object({
  name: z.string().trim().min(1, "Color name is required"),
  hex: z.string().trim().regex(hexColorRegex, "Invalid hex color code (e.g. #1A1A1A)"),
});

const sizeChartSchema = z.object({
  unit: z.string().trim().min(1).optional(),
  headers: z.array(z.string().trim().min(1)).min(1),
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number()]))),
});

const specificationsSchema = z.record(
  z.string().trim().min(1),
  z.union([z.string(), z.number(), z.boolean()]),
);

export const createProductBodySchema = z
  .object({
    name: z.string().trim().min(1, "Product name is required").max(200),
    slug: z.string().trim().min(1).max(220).optional(),
    description: z.string().trim().min(1, "Description is required"),
    category: z.enum(PRODUCT_CATEGORIES),
    brand: z.string().trim().min(1).max(120).optional(),
    price: z.coerce.number().min(0, "Price must be zero or greater"),
    discountPrice: optionalNumberField.optional(),
    colors: parseJsonField(z.array(colorSchema)).optional().default([]),
    sizes: parseJsonField(z.array(z.string().trim().min(1))).optional().default([]),
    sizeChart: parseJsonField(sizeChartSchema).optional(),
    specifications: parseJsonField(specificationsSchema).optional().default({}),
    stock: z.coerce.number().int().min(0).default(0),
    isActive: booleanField.optional().default(true),
    imageAlts: parseJsonField(z.array(z.string().trim())).optional().default([]),
    imageColors: parseJsonField(z.array(z.string().trim())).optional().default([]),
  })
  .refine(
    (data) => data.discountPrice === undefined || data.discountPrice <= data.price,
    {
      message: "discountPrice cannot be greater than price",
      path: ["discountPrice"],
    },
  );

export const updateProductBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    slug: z.string().trim().min(1).max(220).optional(),
    description: z.string().trim().min(1).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    brand: z.string().trim().min(1).max(120).optional(),
    price: z.coerce.number().min(0).optional(),
    discountPrice: optionalNumberField.optional(),
    colors: parseJsonField(z.array(colorSchema)).optional(),
    sizes: parseJsonField(z.array(z.string().trim().min(1))).optional(),
    sizeChart: parseJsonField(sizeChartSchema).optional(),
    specifications: parseJsonField(specificationsSchema).optional(),
    stock: z.coerce.number().int().min(0).optional(),
    isActive: booleanField.optional(),
    imageAlts: parseJsonField(z.array(z.string().trim())).optional().default([]),
    imageColors: parseJsonField(z.array(z.string().trim())).optional().default([]),
    existingImageColors: parseJsonField(
      z.record(z.string().trim().min(1), z.string().trim()),
    ).optional(),
    removeImagePublicIds: parseJsonField(z.array(z.string().trim().min(1))).optional().default([]),
    replaceImages: booleanField.optional().default(false),
  })
  .refine(
    (data) =>
      data.discountPrice === undefined ||
      data.price === undefined ||
      data.discountPrice <= data.price,
    {
      message: "discountPrice cannot be greater than price",
      path: ["discountPrice"],
    },
  );

export const listProductsQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  category: z.enum(PRODUCT_CATEGORIES).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).optional().default("newest"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(12),
});

export const productIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid product ID"),
});

export const productSlugParamsSchema = z.object({
  slug: z.string().trim().min(1, "Product slug is required"),
});

export type CreateProductInput = z.infer<typeof createProductBodySchema>;
export type UpdateProductInput = z.infer<typeof updateProductBodySchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
