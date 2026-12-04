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

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

function toPublicHttpsUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Preview endpoint returned an unsupported URL.");
  }
  if (url.protocol === "http:" && !LOOPBACK_HOSTS.has(url.hostname)) {
    // The Space proxy terminates TLS and forwards plain HTTP to the app, so a
    // backend may advertise its own request scheme as http. An HTTPS Canvas
    // page can only iframe an HTTPS preview.
    url.protocol = "https:";
  }
  return url.toString();
}

/**
 * Ask the active agent-server to expose a loopback dev-server port as a
 * public HTTPS URL. The Canvas backend implements this at
 * `POST /preview/expose`; the control plane returns the sandbox host for the
 * port.
 * A plain agent-server without that route returns 404 and callers should
 * fall back to a URL the agent exposed itself.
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
  if (!payload.url) {
    throw new Error("Preview endpoint did not return a public HTTPS URL.");
  }
  return toPublicHttpsUrl(payload.url);
}

/** Keep the control plane's idle timer from closing a preview being watched. */
export async function touchPreview(): Promise<void> {
  await fetch(`${backendOrigin()}/preview/status`, {
    headers: requestHeaders(),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}

export async function stopPreview(port: number): Promise<void> {
  await fetch(`${backendOrigin()}/preview/stop`, {
    method: "POST",
    headers: requestHeaders(),
    body: JSON.stringify({ port }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}
