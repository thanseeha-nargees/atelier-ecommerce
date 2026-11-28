import type { Product } from "./product";

export interface WishlistData {
  products: Product[];
}

export interface WishlistResponse {
  success: boolean;
  data: WishlistData;
}
