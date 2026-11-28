import { AppError } from "../middleware/errorHandler.js";
import { Product, type ProductDocument } from "../models/product.model.js";
import { Wishlist, type WishlistDocument } from "../models/wishlist.model.js";

export interface WishlistResponseData {
  products: ProductDocument[];
}

async function formatWishlist(
  wishlist: WishlistDocument | null,
): Promise<WishlistResponseData> {
  if (!wishlist || wishlist.products.length === 0) {
    return { products: [] };
  }

  await wishlist.populate({
    path: "products",
    match: { isActive: true },
  });

  const activeProducts = (
    wishlist.products as unknown as Array<ProductDocument | null>
  ).filter((p): p is ProductDocument => Boolean(p && p.isActive));

  return { products: activeProducts };
}

export async function getCustomerWishlist(
  userId: string,
): Promise<WishlistResponseData> {
  const wishlist = await Wishlist.findOne({ user: userId }).exec();
  return formatWishlist(wishlist);
}

export async function addToWishlist(
  userId: string,
  productId: string,
): Promise<WishlistResponseData> {
  const product = await Product.findOne({ _id: productId, isActive: true }).exec();
  if (!product) {
    throw new AppError("Product is unavailable", 404);
  }

  const wishlist = await Wishlist.findOneAndUpdate(
    { user: userId },
    { $addToSet: { products: product._id } },
    { returnDocument: "after", upsert: true },
  ).exec();

  return formatWishlist(wishlist);
}

export async function removeFromWishlist(
  userId: string,
  productId: string,
): Promise<WishlistResponseData> {
  const wishlist = await Wishlist.findOneAndUpdate(
    { user: userId },
    { $pull: { products: productId } },
    { returnDocument: "after" },
  ).exec();

  return formatWishlist(wishlist);
}
