import type {
  AssistantChatResponse,
  AssistantHistoryItem,
} from "@/types/assistant";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  "http://localhost:5000/api/v1";

const ASSISTANT_REQUEST_TIMEOUT_MS = 25_000;

interface ApiErrorPayload {
  success?: boolean;
  error?: {
    message?: string;
    details?: Record<string, string[] | undefined>;
  };
}

async function parseAssistantError(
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

export async function sendAssistantMessage(params: {
  message: string;
  history: AssistantHistoryItem[];
  signal?: AbortSignal;
}): Promise<AssistantChatResponse["data"]> {
  const timeoutController = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, ASSISTANT_REQUEST_TIMEOUT_MS);

  const handleExternalAbort = () => {
    timeoutController.abort();
  };

  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException("Aborted", "AbortError");
    }
    params.signal.addEventListener("abort", handleExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${API_BASE_URL}/assistant/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        message: params.message,
        history: params.history,
      }),
      signal: timeoutController.signal,
    });

    if (!response.ok) {
      throw new Error(
        await parseAssistantError(
          response,
          `Assistant unavailable (${response.status})`,
        ),
      );
    }

    const payload = (await response.json()) as AssistantChatResponse;
    if (!payload?.data || typeof payload.data.reply !== "string") {
      throw new Error("Received an invalid response from ATELIER Concierge.");
    }
    return payload.data;
  } catch (error: unknown) {
    if (timedOut) {
      throw new Error(
        "ATELIER Concierge took too long to respond. Please try again.",
      );
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    if (error instanceof TypeError) {
      throw new Error(
        "Unable to reach ATELIER Concierge. Please check your connection and try again.",
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    params.signal?.removeEventListener("abort", handleExternalAbort);
  }
}
