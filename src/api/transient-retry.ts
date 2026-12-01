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

    // The agent server authenticates with the session key header, never with
    // cookies, and its host answers preflights without
    // Access-Control-Allow-Credentials - a credentialed cross-origin read is
    // rejected outright, so drop credentials for those calls.
    const url = input instanceof Request ? input.url : String(input);
    const crossOrigin =
      new URL(url, window.location.href).origin !== window.location.origin;
    const request = crossOrigin
      ? new Request(input instanceof Request ? input : url, {
          ...(init ?? {}),
          credentials: "omit",
        })
      : input;
    const requestInit = crossOrigin ? undefined : init;

    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await originalFetch(request, requestInit);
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
