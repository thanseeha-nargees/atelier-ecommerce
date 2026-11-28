import crypto from "node:crypto";
import type { SortOrder } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Product, type ProductDocument, type ProductImage } from "../models/product.model.js";
import {
  deleteImagesFromCloudinary,
  uploadMultipleImagesToCloudinary,
} from "./cloudinary.service.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from "../validators/product.validator.js";

export interface PaginatedProductsResult {
  items: ProductDocument[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveUniqueSlug(name: string, explicitSlug?: string): Promise<string> {
  if (explicitSlug) {
    const normalized = toSlug(explicitSlug);
    if (!normalized) {
      throw new AppError("Invalid product slug", 400);
    }
    const existing = await Product.exists({ slug: normalized });
    if (existing) {
      throw new AppError("A product with this slug already exists", 409);
    }
    return normalized;
  }

  const baseSlug = toSlug(name) || "product";
  const existing = await Product.exists({ slug: baseSlug });
  if (!existing) return baseSlug;

  return `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
}

function buildProductImages(
  uploaded: Array<{ secure_url: string; public_id: string }>,
  alts: string[],
  colors: string[],
  fallbackAlt: string,
): ProductImage[] {
  return uploaded.map((img, index) => {
    const color = colors[index]?.trim();
    return {
      secure_url: img.secure_url,
      public_id: img.public_id,
      alt: alts[index] || fallbackAlt,
      ...(color ? { color } : {}),
    };
  });
}

/**
 * Creates a new product and uploads its images to Cloudinary.
 * Cleans up uploaded Cloudinary images if database persistence fails.
 */
export async function createProduct(
  input: CreateProductInput,
  files: Express.Multer.File[],
): Promise<ProductDocument> {
  if (!files || files.length === 0) {
    throw new AppError("At least one product image is required", 400);
  }

  const slug = await resolveUniqueSlug(input.name, input.slug);
  const uploaded = await uploadMultipleImagesToCloudinary(
    files.map((file) => file.buffer),
    { folder: "products" },
  );

  const images = buildProductImages(
    uploaded,
    input.imageAlts,
    input.imageColors,
    input.name,
  );

  try {
    return await Product.create({
      name: input.name,
      slug,
      description: input.description,
      category: input.category,
      brand: input.brand,
      images,
      price: input.price,
      discountPrice: input.discountPrice,
      colors: input.colors,
      sizes: input.sizes,
      sizeChart: input.sizeChart,
      specifications: input.specifications,
      stock: input.stock,
      isActive: input.isActive,
    });
  } catch (error) {
    await deleteImagesFromCloudinary(uploaded.map((img) => img.public_id)).catch((cleanupErr) => {
      console.error("Failed to roll back Cloudinary images after product creation error:", cleanupErr);
    });
    throw error;
  }
}

/**
 * Lists active products with search, category filter, price sorting, and pagination.
 */
export async function listActiveProducts(
  query: ListProductsQuery,
): Promise<PaginatedProductsResult> {
  const filter: Record<string, unknown> = { isActive: true };

  if (query.category) {
    filter.category = query.category;
  }

  if (query.search) {
    filter.name = { $regex: escapeRegex(query.search), $options: "i" };
  }

  const sortMap: Record<ListProductsQuery["sort"], Record<string, SortOrder>> = {
    newest: { createdAt: -1 },
    price_asc: { price: 1, createdAt: -1 },
    price_desc: { price: -1, createdAt: -1 },
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort(sortMap[query.sort])
      .skip(skip)
      .limit(query.limit)
      .lean<ProductDocument[]>()
      .exec(),
    Product.countDocuments(filter).exec(),
  ]);

  return {
    items,
    pagination: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Retrieves a single active product by its unique slug.
 */
export async function getActiveProductBySlug(slug: string): Promise<ProductDocument> {
  const product = await Product.findOne({ slug: slug.toLowerCase(), isActive: true }).exec();
  if (!product) {
    throw new AppError("Product not found", 404);
  }
  return product;
}

/**
 * Updates a product by ID, optionally uploading new images and deleting removed/replaced ones.
 */
export async function updateProductById(
  id: string,
  input: UpdateProductInput,
  files: Express.Multer.File[],
): Promise<ProductDocument> {
  const product = await Product.findById(id).exec();
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  const effectivePrice = input.price ?? product.price;
  const effectiveDiscountPrice =
    input.discountPrice !== undefined ? input.discountPrice : product.discountPrice;

  if (effectiveDiscountPrice !== undefined && effectiveDiscountPrice > effectivePrice) {
    throw new AppError("discountPrice cannot be greater than price", 400);
  }

  if (input.slug !== undefined) {
    const normalizedSlug = toSlug(input.slug);
    if (!normalizedSlug) {
      throw new AppError("Invalid product slug", 400);
    }
    if (normalizedSlug !== product.slug) {
      const duplicate = await Product.exists({ slug: normalizedSlug, _id: { $ne: product._id } });
      if (duplicate) {
        throw new AppError("A product with this slug already exists", 409);
      }
      product.slug = normalizedSlug;
    }
  }

  if (input.replaceImages && files.length === 0) {
    throw new AppError("New images must be provided when replaceImages is true", 400);
  }

  const uploaded =
    files.length > 0
      ? await uploadMultipleImagesToCloudinary(
          files.map((file) => file.buffer),
          { folder: "products" },
        )
      : [];

  const newImages = buildProductImages(
    uploaded,
    input.imageAlts,
    input.imageColors,
    input.name ?? product.name,
  );
  const removeSet = new Set(input.removeImagePublicIds);

  let nextImages: ProductImage[];
  let publicIdsToDelete: string[];

  if (input.replaceImages) {
    publicIdsToDelete = product.images.map((img) => img.public_id);
    nextImages = newImages;
  } else {
    publicIdsToDelete = product.images
      .filter((img) => removeSet.has(img.public_id))
      .map((img) => img.public_id);
    const keptImages = product.images
      .filter((img) => !removeSet.has(img.public_id))
      .map((img) => {
        if (!input.existingImageColors || !(img.public_id in input.existingImageColors)) {
          return img;
        }
        const nextColor = input.existingImageColors[img.public_id]?.trim();
        return {
          secure_url: img.secure_url,
          public_id: img.public_id,
          alt: img.alt,
          ...(nextColor ? { color: nextColor } : {}),
        };
      });
    nextImages = [...keptImages, ...newImages];
  }

  if (nextImages.length === 0) {
    if (uploaded.length > 0) {
      await deleteImagesFromCloudinary(uploaded.map((img) => img.public_id)).catch((cleanupErr) => {
        console.error("Failed to roll back Cloudinary images:", cleanupErr);
      });
    }
    throw new AppError("Product must have at least one image", 400);
  }

  if (input.name !== undefined) product.name = input.name;
  if (input.description !== undefined) product.description = input.description;
  if (input.category !== undefined) product.category = input.category;
  if (input.brand !== undefined) product.brand = input.brand;
  if (input.price !== undefined) product.price = input.price;
  if (input.discountPrice !== undefined) product.discountPrice = input.discountPrice;
  if (input.colors !== undefined) product.colors = input.colors;
  if (input.sizes !== undefined) product.sizes = input.sizes;
  if (input.sizeChart !== undefined) product.sizeChart = input.sizeChart;
  if (input.specifications !== undefined) product.specifications = input.specifications;
  if (input.stock !== undefined) product.stock = input.stock;
  if (input.isActive !== undefined) product.isActive = input.isActive;
  product.images = nextImages;

  try {
    await product.save();
  } catch (error) {
    if (uploaded.length > 0) {
      await deleteImagesFromCloudinary(uploaded.map((img) => img.public_id)).catch((cleanupErr) => {
        console.error("Failed to roll back Cloudinary images after product update error:", cleanupErr);
      });
    }
    throw error;
  }

  if (publicIdsToDelete.length > 0) {
    await deleteImagesFromCloudinary(publicIdsToDelete).catch((cleanupErr) => {
      console.error("Failed to delete removed Cloudinary images:", cleanupErr);
    });
  }

  return product;
}

/**
 * Deletes a product by ID and removes its associated images from Cloudinary.
 */
export async function deleteProductById(id: string): Promise<void> {
  const product = await Product.findByIdAndDelete(id).exec();
  if (!product) {
    throw new AppError("Product not found", 404);
  }

  const publicIds = product.images.map((img) => img.public_id);
  if (publicIds.length > 0) {
    await deleteImagesFromCloudinary(publicIds).catch((cleanupErr) => {
      console.error("Failed to delete product images from Cloudinary:", cleanupErr);
    });
  }
}
