import type { CartData, CartResponse } from "@/types/cart";
import { dedupeInFlight } from "./dedupe";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

const CART_CHANGE_EVENT = "atelier-cart-change";
let cachedCartCount: number | null = null;

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
  };
}

export function getCachedCartCount(): number | null {
  return cachedCartCount;
}

export function notifyCartChanged(nextCount?: number): void {
  if (typeof nextCount === "number") {
    cachedCartCount = nextCount;
  }
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CART_CHANGE_EVENT));
}

export function subscribeToCartChange(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CART_CHANGE_EVENT, callback);
  return () => window.removeEventListener(CART_CHANGE_EVENT, callback);
}

async function parseCartError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as ApiErrorPayload;
    if (body?.error?.message) {
      return body.error.message;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return fallback;
}

export async function fetchCart(
  token: string,
  signal?: AbortSignal,
): Promise<CartData> {
  return dedupeInFlight(
    `cart:${token}`,
    async () => {
      const response = await fetch(`${API_BASE_URL}/cart`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          await parseCartError(response, `Unable to load cart (${response.status})`),
        );
      }

      const payload = (await response.json()) as CartResponse;
      cachedCartCount = payload.data.itemCount;
      return payload.data;
    },
    signal,
  );
}

export async function addToCart(
  token: string,
  input: {
    productId: string;
    quantity: number;
    color?: string;
    size?: string;
  },
): Promise<CartData> {
  const response = await fetch(`${API_BASE_URL}/cart/items`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(
      await parseCartError(response, `Unable to add to cart (${response.status})`),
    );
  }

  const payload = (await response.json()) as CartResponse;
  notifyCartChanged(payload.data.itemCount);
  return payload.data;
}

export async function updateCartItemQuantity(
  token: string,
  itemId: string,
  quantity: number,
): Promise<CartData> {
  const response = await fetch(
    `${API_BASE_URL}/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ quantity }),
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseCartError(response, `Unable to update quantity (${response.status})`),
    );
  }

  const payload = (await response.json()) as CartResponse;
  notifyCartChanged(payload.data.itemCount);
  return payload.data;
}

export async function removeCartItem(
  token: string,
  itemId: string,
): Promise<CartData> {
  const response = await fetch(
    `${API_BASE_URL}/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseCartError(response, `Unable to remove item (${response.status})`),
    );
  }

  const payload = (await response.json()) as CartResponse;
  notifyCartChanged(payload.data.itemCount);
  return payload.data;
}

export async function clearCart(token: string): Promise<CartData> {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(
      await parseCartError(response, `Unable to clear cart (${response.status})`),
    );
  }

  const payload = (await response.json()) as CartResponse;
  notifyCartChanged(payload.data.itemCount);
  return payload.data;
}
