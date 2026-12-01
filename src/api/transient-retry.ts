const RETRYABLE_STATUS = new Set([502, 503, 504]);
const MAX_ATTEMPTS = 5;

/**
 * A self-hosted agent server on free hosting answers 503 while it wakes up, and
 * the first paint fires a dozen reads at once. Retrying idempotent reads keeps
 * that from surfacing as "failed to load" screens.
 */
export function installTransientRetry() {
  if (typeof window === "undefined" || window.__exelynTransientRetry) return;
  window.__exelynTransientRetry = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const idempotent = method === "GET" || method === "HEAD";

    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await originalFetch(input, init);
        if (
          !idempotent ||
          !RETRYABLE_STATUS.has(response.status) ||
          attempt >= MAX_ATTEMPTS
        ) {
          return response;
        }
      } catch (error) {
        if (!idempotent || attempt >= MAX_ATTEMPTS) throw error;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 400 * 2 ** attempt);
      });
    }
  };
}

declare global {
  interface Window {
    __exelynTransientRetry?: boolean;
  }
}
