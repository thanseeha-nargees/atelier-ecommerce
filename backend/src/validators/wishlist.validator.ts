import { z } from "zod";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const addToWishlistBodySchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid product ID"),
});

export const wishlistProductParamsSchema = z.object({
  productId: z.string().regex(objectIdRegex, "Invalid product ID"),
});

export type AddToWishlistInput = z.infer<typeof addToWishlistBodySchema>;
