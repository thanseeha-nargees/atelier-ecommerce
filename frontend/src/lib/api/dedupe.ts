const inFlightRequests = new Map<string, Promise<unknown>>();

function createAbortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function awaitWithSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/**
 * Coalesces concurrent identical in-flight GET requests without caching
 * settled responses, so mutations and subsequent navigations always fetch fresh data.
 */
export function dedupeInFlight<T>(
  key: string,
  fetcher: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  let pending = inFlightRequests.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = fetcher().finally(() => {
      inFlightRequests.delete(key);
    });
    inFlightRequests.set(key, pending);
  }

  return awaitWithSignal(pending, signal);
}
