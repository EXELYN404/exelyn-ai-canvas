/**
 * EXELYN control plane on Cloudflare Workers.
 *
 * One stable origin for the Canvas SPA: it owns an E2B sandbox built from the
 * `exelyn-agent` template (agent server already running in the snapshot) and
 * proxies HTTP + WebSocket traffic to it.
 */

import {
  e2bFetch,
  ensureLlmProfile,
  ensureSandbox,
  findSandbox,
  listSandboxes,
  previewUrl,
  proxyHttp,
  proxyWebSocket,
  sandboxInfo,
  touchSandbox,
  waitUntilReady,
} from "./sandbox.js";
import { handleGithub } from "./github.js";
import { handleTelegram } from "./telegram.js";

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const headers = new Headers();
  if (origin && (allowed.includes(origin) || allowed.includes("*"))) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD");
  headers.set("Access-Control-Allow-Headers", "*");
  headers.set("Access-Control-Expose-Headers", "*");
  return headers;
}

function jsonResponse(body, status, cors) {
  const headers = new Headers(cors);
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}

function suppliedKey(request) {
  const headerKey = request.headers.get("x-session-api-key") || "";
  if (headerKey) return headerKey;
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return new URL(request.url).searchParams.get("session_api_key") || "";
}

function isAuthorized(request, env) {
  if (!env.CONTROL_API_KEY) return true;
  return suppliedKey(request) === env.CONTROL_API_KEY;
}

// The control key may travel as ?session_api_key= for clients that cannot set
// headers; it must never reach the agent server.
function upstreamSearch(url) {
  const params = new URLSearchParams(url.search);
  params.delete("session_api_key");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const cors = corsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (path === "/health") {
      const sandbox = await findSandbox(env);
      return jsonResponse(
        {
          status: "ok",
          backend: "e2b",
          configured: Boolean(env.E2B_API_KEY),
          ready: Boolean(sandbox),
          sandbox_id: sandbox ? sandbox.sandboxID : null,
          error: null,
        },
        200,
        cors,
      );
    }

    if (path === "/api/telegram/webhook") {
      // Telegram cannot send the control key; the route authenticates with the
      // per-webhook secret token instead.
      return await handleTelegram(request, env, ctx);
    }

    const publicServerInfo = path === "/server_info";
    const socketPath = path.startsWith("/sockets/");
    if (!publicServerInfo && !socketPath && !isAuthorized(request, env)) {
      return jsonResponse({ error: "unauthorized" }, 401, cors);
    }

    if (path === "/api/github" || path.startsWith("/api/github/")) {
      return await handleGithub(request, env, cors, path, url);
    }

    if (path === "/e2b/status") {
      const sandbox = await findSandbox(env);
      return jsonResponse(sandboxInfo(env, sandbox), 200, cors);
    }

    if (path === "/e2b/sandbox") {
      try {
        if (request.method === "DELETE") {
          const sandboxes = await listSandboxes(env);
          await Promise.all(
            sandboxes.map((sandbox) =>
              e2bFetch(env, `/sandboxes/${sandbox.sandboxID}`, { method: "DELETE" }),
            ),
          );
          return jsonResponse({ stopped: true }, 200, cors);
        }
        const sandbox = await ensureSandbox(env);
        await waitUntilReady(env, sandbox);
        await ensureLlmProfile(env, sandbox);
        return jsonResponse(sandboxInfo(env, sandbox), 200, cors);
      } catch (error) {
        return jsonResponse({ error: "e2b sandbox unavailable", detail: String(error) }, 503, cors);
      }
    }

    if (path === "/e2b/logs") {
      return jsonResponse({ log: "logs are available in the E2B dashboard" }, 200, cors);
    }

    if (path === "/preview/expose") {
      try {
        let payload = {};
        try {
          payload = await request.json();
        } catch {}
        const port = Number((payload && payload.port) || env.E2B_PREVIEW_PORT || 3000);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          return jsonResponse({ error: "port must be between 1 and 65535" }, 400, cors);
        }
        const sandbox = await ensureSandbox(env);
        return jsonResponse({ url: previewUrl(env, sandbox, port), port, mode: "e2b" }, 200, cors);
      } catch (error) {
        return jsonResponse({ error: "e2b sandbox unavailable", detail: String(error) }, 503, cors);
      }
    }

    if (path === "/preview/status") {
      return jsonResponse({ mode: "e2b", ports: [Number(env.E2B_PREVIEW_PORT || 3000)] }, 200, cors);
    }

    if (path === "/preview/stop") {
      return jsonResponse({ stopped: true }, 200, cors);
    }

    let sandbox;
    try {
      sandbox = await ensureSandbox(env);
      if (!publicServerInfo) {
        await waitUntilReady(env, sandbox);
        await ensureLlmProfile(env, sandbox);
      }
    } catch (error) {
      return jsonResponse({ error: "e2b sandbox unavailable", detail: String(error) }, 503, cors);
    }

    try {
      if (socketPath) {
        return await proxyWebSocket(request, env, sandbox, path, upstreamSearch(url), ctx);
      }
      touchSandbox(env, sandbox, ctx);
      return await proxyHttp(request, env, sandbox, path, upstreamSearch(url), cors);
    } catch (error) {
      return jsonResponse({ error: "e2b sandbox unavailable", detail: String(error) }, 503, cors);
    }
  },
};
