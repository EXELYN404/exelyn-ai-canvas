/**
 * E2B sandbox lifecycle and proxying for the EXELYN control plane.
 *
 * The Worker owns one sandbox built from the `exelyn-agent` template (its
 * snapshot already runs the agent server) and forwards HTTP + WebSocket
 * traffic into it. Everything that knows about E2B lives here; `worker.js`
 * only routes requests and keeps the GitHub surface.
 */

const E2B_API = "https://api.e2b.app";
const APP_TAG = "exelyn-canvas";

async function e2bFetch(env, path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("X-API-Key", env.E2B_API_KEY);
  return fetch(`${E2B_API}${path}`, { ...init, headers });
}

const sandboxState = (sandbox) => String((sandbox && sandbox.state) || "").toLowerCase();

// A paused sandbox keeps the agent server's conversation store, so it has to be
// a candidate even though it is not running right now. Killed sandboxes are
// gone for good and must never be reused.
async function listSandboxes(env) {
  const response = await e2bFetch(env, "/sandboxes");
  if (!response.ok) throw new Error(`E2B list failed: ${response.status} ${await response.text()}`);
  const sandboxes = await response.json();
  return (Array.isArray(sandboxes) ? sandboxes : []).filter(
    (sandbox) =>
      sandbox.metadata && sandbox.metadata.app === APP_TAG && sandboxState(sandbox) !== "killed",
  );
}

async function findSandbox(env) {
  try {
    const sandboxes = await listSandboxes(env);
    sandboxes.sort((a, b) => Date.parse(b.startedAt || 0) - Date.parse(a.startedAt || 0));
    // Prefer one that is already awake; otherwise hand back the newest paused
    // sandbox so its history can be resumed instead of replaced.
    return sandboxes.find((sandbox) => sandboxState(sandbox) === "running") || sandboxes[0] || null;
  } catch {
    return null;
  }
}

async function createSandbox(env) {
  const base = {
    templateID: env.E2B_TEMPLATE || "exelyn-agent",
    timeout: Number(env.E2B_SANDBOX_TIMEOUT || 3600),
    metadata: { app: APP_TAG },
    network: { allowPublicTraffic: true },
  };
  // E2B terminates a sandbox on timeout by default, and that takes the agent
  // server's conversations with it — the reason threads used to disappear after
  // an idle hour. Pausing keeps the filesystem (and memory), and auto-resume
  // wakes it up again on the next request.
  const lifecycle = { autoPause: true, autoPauseMemory: true, autoResume: { enabled: true } };
  const response = await e2bFetch(env, "/sandboxes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...base, ...lifecycle }),
  });
  if (response.ok) return await response.json();
  const detail = await response.text();
  if (response.status === 400) {
    // Older API versions reject the lifecycle fields. A sandbox that may be
    // killed later still beats no sandbox at all.
    const fallback = await e2bFetch(env, "/sandboxes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(base),
    });
    if (fallback.ok) return await fallback.json();
    throw new Error(`E2B create failed: ${fallback.status} ${await fallback.text()}`);
  }
  throw new Error(`E2B create failed: ${response.status} ${detail}`);
}

// A paused sandbox has to be woken up before its agent server can answer. When
// auto-resume is not available the resume call does it explicitly; a sandbox
// that refuses both is left alone and a fresh one is created instead.
async function resumeSandbox(env, sandbox) {
  if (!sandbox) return null;
  if (sandboxState(sandbox) === "running") return sandbox;
  const response = await e2bFetch(env, `/sandboxes/${sandbox.sandboxID}/resume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeout: Number(env.E2B_SANDBOX_TIMEOUT || 3600) }),
  });
  if (response.ok) return await response.json();
  // 409 means it is already running, or its snapshot cannot be restored with
  // memory; traffic may still wake it, so keep the sandbox and let the caller try.
  if (response.status === 409) return sandbox;
  return null;
}

async function ensureSandbox(env) {
  const existing = await findSandbox(env);
  if (existing) {
    const usable = await resumeSandbox(env, existing);
    if (usable) return usable;
  }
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

// E2B can rebuild the sandbox at any time, and the agent server then loses the
// LLM profile that points at the proxy. Re-create and activate it once per
// sandbox per isolate; the check is idempotent.
const configuredSandboxes = new Set();

async function ensureLlmProfile(env, sandbox) {
  if (!sandbox || !env.LLM_PROXY_KEY || !env.LLM_PROXY_BASE_URL) return;
  if (configuredSandboxes.has(sandbox.sandboxID)) return;

  const base = agentBase(env, sandbox);
  const headers = {
    "x-session-api-key": env.AGENT_KEY,
    "Content-Type": "application/json",
  };
  let needsProfile = true;
  try {
    const current = await fetch(`${base}/api/profiles`, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (current.ok) {
      const data = await current.json();
      const profile = (data.profiles || []).find(
        (entry) => entry.name === "default",
      );
      needsProfile =
        !profile ||
        profile.base_url !== env.LLM_PROXY_BASE_URL ||
        !profile.api_key_set ||
        data.active_profile !== "default";
    }
  } catch {
    // An unreadable profile list is treated as missing.
  }
  if (!needsProfile) {
    configuredSandboxes.add(sandbox.sandboxID);
    return;
  }

  const llm = {
    model: env.LLM_MODEL || "openai/exelyn-v2",
    base_url: env.LLM_PROXY_BASE_URL,
    api_key: env.LLM_PROXY_KEY,
    timeout: 300,
    num_retries: 5,
    retry_min_wait: 8,
    retry_max_wait: 64,
  };
  const saved = await fetch(`${base}/api/profiles/default`, {
    method: "POST",
    headers,
    body: JSON.stringify({ llm }),
    signal: AbortSignal.timeout(30000),
  });
  if (!saved.ok) return;
  const activated = await fetch(`${base}/api/profiles/default/activate`, {
    method: "POST",
    headers,
    body: "{}",
    signal: AbortSignal.timeout(30000),
  });
  if (activated.ok) configuredSandboxes.add(sandbox.sandboxID);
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

export {
  agentBase,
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
};
