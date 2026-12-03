/**
 * EXELYN control plane on Cloudflare Workers.
 *
 * One stable origin for the Canvas SPA: it owns an E2B sandbox built from the
 * `exelyn-agent` template (agent server already running in the snapshot) and
 * proxies HTTP + WebSocket traffic to it.
 */

const E2B_API = "https://api.e2b.app";
const APP_TAG = "exelyn-canvas";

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

async function e2bFetch(env, path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("X-API-Key", env.E2B_API_KEY);
  return fetch(`${E2B_API}${path}`, { ...init, headers });
}

async function listSandboxes(env) {
  const response = await e2bFetch(env, "/sandboxes");
  if (!response.ok) throw new Error(`E2B list failed: ${response.status} ${await response.text()}`);
  const sandboxes = await response.json();
  return (Array.isArray(sandboxes) ? sandboxes : []).filter(
    (sandbox) => sandbox.state === "running" && sandbox.metadata && sandbox.metadata.app === APP_TAG,
  );
}

async function findSandbox(env) {
  try {
    const sandboxes = await listSandboxes(env);
    sandboxes.sort((a, b) => Date.parse(b.startedAt || 0) - Date.parse(a.startedAt || 0));
    return sandboxes[0] || null;
  } catch {
    return null;
  }
}

async function createSandbox(env) {
  const response = await e2bFetch(env, "/sandboxes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateID: env.E2B_TEMPLATE || "exelyn-agent",
      timeout: Number(env.E2B_SANDBOX_TIMEOUT || 3600),
      metadata: { app: APP_TAG },
      network: { allowPublicTraffic: true },
    }),
  });
  if (!response.ok) throw new Error(`E2B create failed: ${response.status} ${await response.text()}`);
  return await response.json();
}

async function ensureSandbox(env) {
  const existing = await findSandbox(env);
  if (existing) return existing;
  return await createSandbox(env);
}

// Extend the sandbox only when less than half its lifetime is left, so an
// active session never expires but idle sandboxes still free themselves.
async function touchSandbox(env, sandbox, ctx) {
  if (!sandbox || !sandbox.endAt) return;
  const ttl = Number(env.E2B_SANDBOX_TIMEOUT || 3600) * 1000;
  const remaining = Date.parse(sandbox.endAt) - Date.now();
  if (Number.isFinite(remaining) && remaining > ttl / 2) return;
  const work = e2bFetch(env, `/sandboxes/${sandbox.sandboxID}/timeout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeout: Number(env.E2B_SANDBOX_TIMEOUT || 3600) }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(work);
  else await work;
}

async function waitUntilReady(env, sandbox, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  const target = `https://${env.E2B_AGENT_PORT || 8000}-${sandbox.sandboxID}.e2b.app/server_info`;
  let lastError = "";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(target, {
        headers: { "x-session-api-key": env.AGENT_KEY },
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return true;
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = String(error && error.message ? error.message : error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`agent server not ready: ${lastError}`);
}

function agentBase(env, sandbox) {
  return `https://${env.E2B_AGENT_PORT || 8000}-${sandbox.sandboxID}.e2b.app`;
}

function previewUrl(env, sandbox, port) {
  return `https://${port}-${sandbox.sandboxID}.e2b.app/`;
}

function sandboxInfo(env, sandbox) {
  if (!sandbox) {
    return { configured: Boolean(env.E2B_API_KEY), ready: false, mode: "e2b", sandbox_id: null };
  }
  return {
    configured: Boolean(env.E2B_API_KEY),
    ready: true,
    mode: "e2b",
    sandbox_id: sandbox.sandboxID,
    agent_url: agentBase(env, sandbox),
    preview_url: previewUrl(env, sandbox, env.E2B_PREVIEW_PORT || 3000),
    agent_port: Number(env.E2B_AGENT_PORT || 8000),
    preview_port: Number(env.E2B_PREVIEW_PORT || 3000),
    started_at: sandbox.startedAt,
    ends_at: sandbox.endAt,
    error: null,
  };
}

async function proxyHttp(request, env, sandbox, path, search, cors) {
  const headers = new Headers(request.headers);
  for (const name of [
    "host",
    "authorization",
    "x-session-api-key",
    "cf-connecting-ip",
    "cf-ray",
    "cf-ipcountry",
    "cdn-loop",
  ]) {
    headers.delete(name);
  }
  headers.set("x-session-api-key", env.AGENT_KEY);

  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }

  const upstream = await fetch(`${agentBase(env, sandbox)}${path}${search}`, init);
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-length");
  responseHeaders.delete("content-encoding");
  cors.forEach((value, key) => responseHeaders.set(key, value));
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

// Browsers cannot set headers on a WebSocket upgrade, so the socket is only
// accepted locally and the upstream connection is opened after the first frame
// authenticates. This keeps unauthenticated clients from ever reaching the
// agent server.
async function proxyWebSocket(request, env, sandbox, path, search, ctx) {
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();

  let upstream = null;
  let closed = false;

  const closeBoth = (code = 1000, reason = "") => {
    if (closed) return;
    closed = true;
    try {
      if (upstream) upstream.close(code, reason);
    } catch {}
    try {
      server.close(code, reason);
    } catch {}
  };

  const connectUpstream = async (authFrame) => {
    const response = await fetch(`${agentBase(env, sandbox)}${path}${search}`, {
      headers: { Upgrade: "websocket", "x-session-api-key": env.AGENT_KEY },
    });
    if (response.status !== 101 || !response.webSocket) {
      throw new Error(`upstream websocket ${response.status}`);
    }
    upstream = response.webSocket;
    upstream.accept();
    upstream.addEventListener("message", (event) => {
      try {
        server.send(event.data);
      } catch {
        closeBoth();
      }
    });
    upstream.addEventListener("close", (event) => closeBoth(event.code, event.reason));
    upstream.addEventListener("error", () => closeBoth(1011, "upstream error"));
    if (authFrame) upstream.send(JSON.stringify(authFrame));
    touchSandbox(env, sandbox, ctx);
  };

  const authTimer = setTimeout(() => {
    if (!upstream) closeBoth(1008, "auth timeout");
  }, 10000);

  server.addEventListener("message", (event) => {
    const payload = event.data;
    if (!upstream) {
      if (typeof payload !== "string") {
        closeBoth(1008, "auth required");
        return;
      }
      let frame;
      try {
        frame = JSON.parse(payload);
      } catch {
        closeBoth(1008, "auth required");
        return;
      }
      if (frame.type !== "auth") {
        closeBoth(1008, "auth required");
        return;
      }
      if (env.CONTROL_API_KEY && frame.session_api_key !== env.CONTROL_API_KEY) {
        closeBoth(1008, "unauthorized");
        return;
      }
      frame.session_api_key = env.AGENT_KEY;
      clearTimeout(authTimer);
      connectUpstream(frame).catch(() => closeBoth(1011, "upstream unavailable"));
      return;
    }
    try {
      upstream.send(payload);
    } catch {
      closeBoth();
    }
  });

  server.addEventListener("close", (event) => closeBoth(event.code, event.reason));
  server.addEventListener("error", () => closeBoth(1011, "client error"));

  return new Response(null, { status: 101, webSocket: client });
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

    const publicServerInfo = path === "/server_info";
    const socketPath = path.startsWith("/sockets/");
    if (!publicServerInfo && !socketPath && !isAuthorized(request, env)) {
      return jsonResponse({ error: "unauthorized" }, 401, cors);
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
      if (!publicServerInfo) await waitUntilReady(env, sandbox);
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
