import type { Product } from "@/types/product";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
    details?: Record<string, string[] | undefined>;
  };
}

interface ProductMutationResponse {
  success: boolean;
  data: Product;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as ApiErrorPayload;
    if (body?.error?.details) {
      const detailMessages = Object.entries(body.error.details)
        .flatMap(([field, msgs]) => (msgs ?? []).map((msg) => `${field}: ${msg}`));
      if (detailMessages.length > 0) {
        return detailMessages.join(" · ");
      }
    }
    if (body?.error?.message) {
      return body.error.message;
    }
  } catch {
    // Fall back to default message when body is not JSON
  }
  return fallback;
}

export async function createAdminProduct(
  formData: FormData,
  token: string,
): Promise<Product> {
  const response = await fetch(`${API_BASE_URL}/products`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to create product (${response.status})`),
    );
  }

  const payload = (await response.json()) as ProductMutationResponse;
  return payload.data;
}

export async function updateAdminProduct(
  id: string,
  formData: FormData,
  token: string,
): Promise<Product> {
  const response = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to update product (${response.status})`),
    );
  }

  const payload = (await response.json()) as ProductMutationResponse;
  return payload.data;
}

export async function deleteAdminProduct(id: string, token: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Failed to delete product (${response.status})`),
    );
  }
}
