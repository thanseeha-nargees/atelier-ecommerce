import type { WishlistData, WishlistResponse } from "@/types/wishlist";
import { dedupeInFlight } from "./dedupe";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
  };
}

async function parseWishlistError(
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

export async function fetchWishlist(
  token: string,
  signal?: AbortSignal,
): Promise<WishlistData> {
  return dedupeInFlight(
    `wishlist:${token}`,
    async () => {
      const response = await fetch(`${API_BASE_URL}/wishlist`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          await parseWishlistError(
            response,
            `Unable to load wishlist (${response.status})`,
          ),
        );
      }

      const payload = (await response.json()) as WishlistResponse;
      return payload.data;
    },
    signal,
  );
}

export async function addToWishlist(
  token: string,
  productId: string,
): Promise<WishlistData> {
  const response = await fetch(`${API_BASE_URL}/wishlist`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ productId }),
  });

  if (!response.ok) {
    throw new Error(
      await parseWishlistError(
        response,
        `Unable to save to wishlist (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as WishlistResponse;
  return payload.data;
}

export async function removeFromWishlist(
  token: string,
  productId: string,
): Promise<WishlistData> {
  const response = await fetch(
    `${API_BASE_URL}/wishlist/${encodeURIComponent(productId)}`,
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
      await parseWishlistError(
        response,
        `Unable to remove from wishlist (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as WishlistResponse;
  return payload.data;
}
