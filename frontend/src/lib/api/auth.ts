import type { AuthResponse, AuthUser, LoginPayload, RegisterPayload } from "@/types/auth";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

export class AuthApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
  }
}

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
    details?: Record<string, string[] | undefined>;
  };
}

interface MeResponse {
  success: boolean;
  data: AuthUser;
}

async function parseAuthError(response: Response, fallback: string): Promise<string> {
  try {
    const errorBody = (await response.json()) as ApiErrorPayload;
    if (errorBody?.error?.details) {
      const detailMessages = Object.values(errorBody.error.details)
        .flat()
        .filter((msg): msg is string => Boolean(msg));
      if (detailMessages.length > 0) {
        return detailMessages.join(" · ");
      }
    }
    if (errorBody?.error?.message) {
      return errorBody.error.message;
    }
  } catch {
    // Fall back to HTTP status message when response body is not JSON
  }
  return fallback;
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await parseAuthError(response, `Sign in failed (${response.status})`),
    );
  }

  return (await response.json()) as AuthResponse;
}

export async function registerCustomer(
  payload: RegisterPayload,
): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      name: payload.name,
      email: payload.email,
      password: payload.password,
    }),
  });

  if (!response.ok) {
    throw new AuthApiError(
      await parseAuthError(response, `Registration failed (${response.status})`),
      response.status,
    );
  }

  return (await response.json()) as AuthResponse;
}

export async function fetchCurrentUser(
  token: string,
  signal?: AbortSignal,
): Promise<AuthUser> {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    signal,
  });

  if (!response.ok) {
    throw new AuthApiError(
      await parseAuthError(response, `Session verification failed (${response.status})`),
      response.status,
    );
  }

  const payload = (await response.json()) as MeResponse;
  return payload.data;
}

export async function requestPasswordReset(
  email: string,
): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    throw new AuthApiError(
      await parseAuthError(
        response,
        `Unable to process request (${response.status})`,
      ),
      response.status,
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: { message: string };
  };
  return payload.data;
}

export async function verifyPasswordResetToken(
  token: string,
  signal?: AbortSignal,
): Promise<{ valid: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/auth/reset-password/verify?token=${encodeURIComponent(token)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal,
    },
  );

  if (!response.ok) {
    throw new AuthApiError(
      await parseAuthError(
        response,
        "This password reset link is invalid or has expired.",
      ),
      response.status,
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: { valid: boolean };
  };
  return payload.data;
}

export async function resetPassword(input: {
  token: string;
  password: string;
}): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new AuthApiError(
      await parseAuthError(
        response,
        `Unable to reset password (${response.status})`,
      ),
      response.status,
    );
  }

  const payload = (await response.json()) as {
    success: boolean;
    data: { message: string };
  };
  return payload.data;
}
