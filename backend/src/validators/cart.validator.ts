import { z } from "zod";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const addToCartBodySchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid product ID"),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").default(1),
  color: z.string().trim().min(1).optional(),
  size: z.string().trim().min(1).optional(),
});

export const updateCartItemBodySchema = z.object({
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
});

export const cartItemParamsSchema = z.object({
  itemId: z.string().regex(objectIdRegex, "Invalid cart item ID"),
});

export type AddToCartInput = z.infer<typeof addToCartBodySchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemBodySchema>;
