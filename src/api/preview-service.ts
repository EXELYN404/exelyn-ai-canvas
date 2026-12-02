import { getActiveBackend } from "#/api/backend-registry/active-store";

interface PreviewExposeResponse {
  url?: string;
  error?: string;
}

function backendOrigin(): string {
  const backend = getActiveBackend().backend;
  if (!backend.host) {
    throw new Error("No backend is configured.");
  }
  return backend.host.replace(/\/+$/, "");
}

function requestHeaders(): Record<string, string> {
  const backend = getActiveBackend().backend;
  return {
    "content-type": "application/json",
    ...(backend.apiKey ? { "x-session-api-key": backend.apiKey } : {}),
  };
}

/**
 * Ask the active agent-server to expose a loopback dev-server port through a
 * public HTTPS tunnel. The Canvas backend implements this at
 * `POST /preview/expose`; a plain agent-server without that route returns 404
 * and callers should fall back to a URL the agent exposed itself.
 */
export async function exposePreview(port: number): Promise<string> {
  const response = await fetch(`${backendOrigin()}/preview/expose`, {
    method: "POST",
    headers: requestHeaders(),
    body: JSON.stringify({ port }),
    signal: AbortSignal.timeout(60_000),
  });
  const payload = (await response
    .json()
    .catch(() => ({}))) as PreviewExposeResponse;
  if (!response.ok) {
    throw new Error(
      payload.error || `Preview request failed (${response.status})`,
    );
  }
  if (!payload.url || !/^https:\/\//i.test(payload.url)) {
    throw new Error("Preview endpoint did not return a public HTTPS URL.");
  }
  return payload.url;
}

export async function stopPreview(port: number): Promise<void> {
  await fetch(`${backendOrigin()}/preview/stop`, {
    method: "POST",
    headers: requestHeaders(),
    body: JSON.stringify({ port }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}
