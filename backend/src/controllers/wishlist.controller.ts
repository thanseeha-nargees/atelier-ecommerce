import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler.js";
import {
  addToWishlist,
  getCustomerWishlist,
  removeFromWishlist,
} from "../services/wishlist.service.js";
import type { AddToWishlistInput } from "../validators/wishlist.validator.js";

function requireUserId(req: Request): string {
  if (!req.user?.id) {
    throw new AppError("Authentication required", 401);
  }
  return req.user.id;
}

export async function getWishlistHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const wishlist = await getCustomerWishlist(requireUserId(req));
    res.status(200).json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
}

export async function addToWishlistHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { productId } = req.body as AddToWishlistInput;
    const wishlist = await addToWishlist(requireUserId(req), productId);
    res.status(200).json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
}

export async function removeFromWishlistHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const wishlist = await removeFromWishlist(
      requireUserId(req),
      String(req.params.productId),
    );
    res.status(200).json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
}
