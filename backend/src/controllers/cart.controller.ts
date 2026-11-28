import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middleware/errorHandler.js";
import {
  addItemToCart,
  clearCustomerCart,
  getCustomerCart,
  removeCartItem,
  updateCartItemQuantity,
} from "../services/cart.service.js";
import type {
  AddToCartInput,
  UpdateCartItemInput,
} from "../validators/cart.validator.js";

function requireUserId(req: Request): string {
  if (!req.user?.id) {
    throw new AppError("Authentication required", 401);
  }
  return req.user.id;
}

export async function getCartHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cart = await getCustomerCart(requireUserId(req));
    res.status(200).json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
}

export async function addToCartHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cart = await addItemToCart(
      requireUserId(req),
      req.body as AddToCartInput,
    );
    res.status(200).json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
}

export async function updateCartItemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { quantity } = req.body as UpdateCartItemInput;
    const cart = await updateCartItemQuantity(
      requireUserId(req),
      String(req.params.itemId),
      quantity,
    );
    res.status(200).json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
}

export async function removeCartItemHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cart = await removeCartItem(
      requireUserId(req),
      String(req.params.itemId),
    );
    res.status(200).json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
}

export async function clearCartHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cart = await clearCustomerCart(requireUserId(req));
    res.status(200).json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
}
