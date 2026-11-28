import type {
  Product,
  ProductCategory,
  ProductDetailResponse,
  ProductListResponse,
  ProductSortOption,
} from "@/types/product";
import { dedupeInFlight } from "./dedupe";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

export interface ListProductsParams {
  search?: string;
  category?: ProductCategory;
  sort?: ProductSortOption;
  page?: number;
  limit?: number;
}

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
  };
}

export class ProductNotFoundError extends Error {
  constructor(message = "Product not found") {
    super(message);
    this.name = "ProductNotFoundError";
  }
}

async function extractApiErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const errorBody = (await response.json()) as ApiErrorPayload;
    if (errorBody?.error?.message) {
      return errorBody.error.message;
    }
  } catch {
    // Fall back to status message when response body is not JSON
  }
  return fallback;
}

export async function fetchProducts(
  params: ListProductsParams = {},
  signal?: AbortSignal,
): Promise<ProductListResponse> {
  const query = new URLSearchParams();

  if (params.search?.trim()) {
    query.set("search", params.search.trim());
  }
  if (params.category) {
    query.set("category", params.category);
  }
  if (params.sort) {
    query.set("sort", params.sort);
  }
  if (params.page && params.page > 1) {
    query.set("page", String(params.page));
  }
  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const queryString = query.toString();
  const url = `${API_BASE_URL}/products${queryString ? `?${queryString}` : ""}`;

  return dedupeInFlight(
    `products:${url}`,
    async () => {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          await extractApiErrorMessage(
            response,
            `Unable to load products (${response.status})`,
          ),
        );
      }

      return (await response.json()) as ProductListResponse;
    },
    signal,
  );
}

export async function fetchProductBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<Product> {
  const response = await fetch(
    `${API_BASE_URL}/products/${encodeURIComponent(slug)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal,
    },
  );

  if (response.status === 404) {
    throw new ProductNotFoundError("This piece is no longer available.");
  }

  if (!response.ok) {
    throw new Error(
      await extractApiErrorMessage(
        response,
        `Unable to load product (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as ProductDetailResponse;
  return payload.data;
}
