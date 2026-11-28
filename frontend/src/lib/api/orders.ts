import type {
  CheckoutSummaryData,
  CreateOrderPayload,
  CreateOrderResponseData,
  Order,
  VerifyPaymentPayload,
} from "@/types/order";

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

async function parseOrderError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as ApiErrorPayload;
    if (body?.error?.details) {
      const detailMessages = Object.values(body.error.details)
        .flat()
        .filter((msg): msg is string => Boolean(msg));
      if (detailMessages.length > 0) {
        return detailMessages.join(" · ");
      }
    }
    if (body?.error?.message) {
      return body.error.message;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return fallback;
}

export async function fetchCheckoutSummary(
  token: string,
  signal?: AbortSignal,
): Promise<CheckoutSummaryData> {
  const response = await fetch(`${API_BASE_URL}/orders/checkout-summary`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await parseOrderError(
        response,
        `Unable to load checkout summary (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: CheckoutSummaryData;
  };
  return payload.data;
}

export async function createOrder(
  token: string,
  input: CreateOrderPayload,
): Promise<CreateOrderResponseData> {
  const response = await fetch(`${API_BASE_URL}/orders`, {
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
      await parseOrderError(
        response,
        `Unable to place order (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: CreateOrderResponseData;
  };
  return payload.data;
}

export async function verifyOrderPayment(
  token: string,
  input: VerifyPaymentPayload,
): Promise<Order> {
  const response = await fetch(`${API_BASE_URL}/orders/verify-payment`, {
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
      await parseOrderError(
        response,
        `Payment verification failed (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: Order;
  };
  return payload.data;
}

export async function fetchMyOrders(
  token: string,
  signal?: AbortSignal,
): Promise<Order[]> {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await parseOrderError(
        response,
        `Unable to load orders (${response.status})`,
      ),
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: Order[];
  };
  return payload.data;
}

export async function fetchOrderById(
  token: string,
  orderId: string,
  signal?: AbortSignal,
): Promise<Order> {
  const response = await fetch(
    `${API_BASE_URL}/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseOrderError(response, `Unable to load order (${response.status})`),
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: Order;
  };
  return payload.data;
}

export async function downloadOrderInvoicePdf(
  token: string,
  orderId: string,
): Promise<Blob> {
  const response = await fetch(
    `${API_BASE_URL}/orders/${encodeURIComponent(orderId)}/invoice`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/pdf",
      },
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseOrderError(
        response,
        `Unable to download invoice (${response.status})`,
      ),
    );
  }

  return response.blob();
}
