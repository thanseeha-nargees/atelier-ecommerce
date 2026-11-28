import type { Types } from "mongoose";
import { AppError } from "../middleware/errorHandler.js";
import { Cart, type CartDocument } from "../models/cart.model.js";
import { Product, type ProductDocument } from "../models/product.model.js";
import type { AddToCartInput } from "../validators/cart.validator.js";

export interface PopulatedCartItem {
  id: string;
  product: {
    _id: string;
    name: string;
    slug: string;
    category: string;
    brand?: string;
    images: ProductDocument["images"];
    price: number;
    discountPrice?: number;
    stock: number;
    isActive: boolean;
  } | null;
  color?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  priceSnapshot: number;
  isAvailable: boolean;
}

export interface CartSummaryResponse {
  items: PopulatedCartItem[];
  subtotal: number;
  total: number;
  itemCount: number;
}

function getEffectiveUnitPrice(product: Pick<ProductDocument, "price" | "discountPrice">): number {
  return product.discountPrice !== undefined && product.discountPrice < product.price
    ? product.discountPrice
    : product.price;
}

function resolveColorOption(product: ProductDocument, requestedColor?: string): string | undefined {
  if (product.colors.length === 0) {
    return undefined;
  }

  if (!requestedColor) {
    return product.colors[0]?.name;
  }

  const matched = product.colors.find(
    (c) => c.name.trim().toLowerCase() === requestedColor.trim().toLowerCase(),
  );
  if (!matched) {
    throw new AppError(`Selected colour "${requestedColor}" is not available for this product`, 400);
  }
  return matched.name;
}

function resolveSizeOption(product: ProductDocument, requestedSize?: string): string | undefined {
  if (product.sizes.length === 0) {
    return undefined;
  }

  if (!requestedSize) {
    return product.sizes[0];
  }

  const matched = product.sizes.find(
    (s) => s.trim().toLowerCase() === requestedSize.trim().toLowerCase(),
  );
  if (!matched) {
    throw new AppError(`Selected size "${requestedSize}" is not available for this product`, 400);
  }
  return matched;
}

async function formatCart(cart: CartDocument | null): Promise<CartSummaryResponse> {
  if (!cart || cart.items.length === 0) {
    return {
      items: [],
      subtotal: 0,
      total: 0,
      itemCount: 0,
    };
  }

  await cart.populate({
    path: "items.product",
    select: "name slug category brand images price discountPrice stock isActive",
  });

  let subtotal = 0;
  let itemCount = 0;

  const items: PopulatedCartItem[] = cart.items.map((item) => {
    const populatedProduct = item.product as unknown as ProductDocument | null;
    const isAvailable = Boolean(
      populatedProduct &&
        populatedProduct.isActive &&
        populatedProduct.stock >= item.quantity,
    );

    const unitPrice =
      populatedProduct && populatedProduct.isActive
        ? getEffectiveUnitPrice(populatedProduct)
        : item.priceSnapshot;

    const lineTotal = Number((unitPrice * item.quantity).toFixed(2));

    if (populatedProduct && populatedProduct.isActive) {
      subtotal += lineTotal;
    }
    itemCount += item.quantity;

    return {
      id: String(item._id),
      product: populatedProduct
        ? {
            _id: String(populatedProduct._id),
            name: populatedProduct.name,
            slug: populatedProduct.slug,
            category: populatedProduct.category,
            brand: populatedProduct.brand,
            images: populatedProduct.images,
            price: populatedProduct.price,
            discountPrice: populatedProduct.discountPrice,
            stock: populatedProduct.stock,
            isActive: populatedProduct.isActive,
          }
        : null,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      priceSnapshot: item.priceSnapshot,
      isAvailable,
    };
  });

  const roundedSubtotal = Number(subtotal.toFixed(2));

  return {
    items,
    subtotal: roundedSubtotal,
    total: roundedSubtotal,
    itemCount,
  };
}

export async function getCustomerCart(userId: string): Promise<CartSummaryResponse> {
  const cart = await Cart.findOne({ user: userId }).exec();
  return formatCart(cart);
}

export async function addItemToCart(
  userId: string,
  input: AddToCartInput,
): Promise<CartSummaryResponse> {
  const product = await Product.findById(input.productId).exec();
  if (!product || !product.isActive) {
    throw new AppError("Product is unavailable", 404);
  }

  if (product.stock <= 0) {
    throw new AppError("This product is currently out of stock", 400);
  }

  const resolvedColor = resolveColorOption(product, input.color);
  const resolvedSize = resolveSizeOption(product, input.size);
  const unitPrice = getEffectiveUnitPrice(product);

  let cart = await Cart.findOne({ user: userId }).exec();
  if (!cart) {
    cart = new Cart({ user: userId, items: [] });
  }

  const existingItem = cart.items.find(
    (item) =>
      String(item.product) === String(product._id) &&
      (item.color ?? "") === (resolvedColor ?? "") &&
      (item.size ?? "") === (resolvedSize ?? ""),
  );

  if (existingItem) {
    const nextQty = existingItem.quantity + input.quantity;
    if (nextQty > product.stock) {
      throw new AppError(
        `Only ${product.stock} unit(s) available in stock`,
        400,
      );
    }
    existingItem.quantity = nextQty;
    existingItem.priceSnapshot = unitPrice;
  } else {
    if (input.quantity > product.stock) {
      throw new AppError(
        `Only ${product.stock} unit(s) available in stock`,
        400,
      );
    }
    cart.items.push({
      product: product._id as Types.ObjectId,
      color: resolvedColor,
      size: resolvedSize,
      quantity: input.quantity,
      priceSnapshot: unitPrice,
    });
  }

  await cart.save();
  return formatCart(cart);
}

export async function updateCartItemQuantity(
  userId: string,
  itemId: string,
  quantity: number,
): Promise<CartSummaryResponse> {
  const cart = await Cart.findOne({ user: userId }).exec();
  if (!cart) {
    throw new AppError("Cart not found", 404);
  }

  const item = cart.items.id(itemId);
  if (!item) {
    throw new AppError("Cart item not found", 404);
  }

  const product = await Product.findById(item.product).exec();
  if (!product || !product.isActive) {
    throw new AppError("Product is no longer available", 400);
  }

  if (quantity > product.stock) {
    throw new AppError(
      `Only ${product.stock} unit(s) available in stock`,
      400,
    );
  }

  item.quantity = quantity;
  item.priceSnapshot = getEffectiveUnitPrice(product);

  await cart.save();
  return formatCart(cart);
}

export async function removeCartItem(
  userId: string,
  itemId: string,
): Promise<CartSummaryResponse> {
  const cart = await Cart.findOne({ user: userId }).exec();
  if (!cart) {
    throw new AppError("Cart not found", 404);
  }

  const item = cart.items.id(itemId);
  if (!item) {
    throw new AppError("Cart item not found", 404);
  }

  item.deleteOne();
  await cart.save();
  return formatCart(cart);
}

export async function clearCustomerCart(userId: string): Promise<CartSummaryResponse> {
  const cart = await Cart.findOne({ user: userId }).exec();
  if (!cart) {
    return formatCart(null);
  }

  cart.items.splice(0, cart.items.length);
  await cart.save();
  return formatCart(cart);
}
