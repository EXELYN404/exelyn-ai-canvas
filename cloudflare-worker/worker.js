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

// ─── GitHub repository context ─────────────────────────────────────────────
// Canvas links GitHub with the OAuth provider token Supabase returns, then
// lists repositories, branches and trees. Those routes are not part of the
// agent-server surface the sandbox exposes, so the Worker owns them: the token
// is checked against the GitHub API and kept in KV (`GITHUB_STORE`), never
// returned to the browser.
const GITHUB_API = "https://api.github.com";
const GITHUB_HEADERS = {
  accept: "application/vnd.github+json",
  "x-github-api-version": "2022-11-28",
  "user-agent": "EXELYN-AI",
};
const GITHUB_SESSION_KEY = "github:session";
const GITHUB_NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const GITHUB_BRANCH = /^[A-Za-z0-9._/-]{1,200}$/;
const GITHUB_CONVERSATION = /^[A-Za-z0-9_-]{1,100}$/;

function githubJson(body, status, cors) {
  const headers = new Headers(cors);
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

const githubConversationKey = (id) => `github:conversation:${id}`;

function validBranch(branch) {
  if (!GITHUB_BRANCH.test(branch)) return false;
  return !(
    branch.startsWith("-") ||
    branch.startsWith("/") ||
    branch.startsWith(".") ||
    branch.endsWith("/") ||
    branch.endsWith(".") ||
    branch.endsWith(".lock") ||
    branch.includes("..") ||
    branch.includes("//") ||
    branch.includes("@{")
  );
}

async function githubSession(env) {
  if (!env.GITHUB_STORE) return null;
  try {
    const record = await env.GITHUB_STORE.get(GITHUB_SESSION_KEY, "json");
    return record && record.token ? record : null;
  } catch {
    return null;
  }
}

function githubFailure(response, cors, resetHeader, remaining) {
  const reset = resetHeader || "";
  if (response.status === 401) {
    return githubJson(
      {
        error: "github_token_invalid",
        message: "Token GitHub tidak valid. Hubungkan ulang akun GitHub.",
      },
      401,
      cors,
    );
  }
  if (response.status === 429 || remaining === "0") {
    return githubJson(
      {
        error: "github_rate_limited",
        message: "Batas API GitHub tercapai. Coba lagi nanti.",
        reset_at: reset && /^\d+$/.test(reset) ? Number(reset) : null,
      },
      429,
      cors,
    );
  }
  if (response.status === 403) {
    return githubJson(
      {
        error: "github_forbidden",
        message: "Akses repositori ditolak. Pastikan izin `repo` sudah disetujui.",
      },
      403,
      cors,
    );
  }
  return githubJson(
    {
      error: "github_error",
      message: `GitHub API ${response.status}`,
    },
    502,
    cors,
  );
}

async function githubFetch(token, path, init = {}) {
  return fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      ...GITHUB_HEADERS,
      authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
}

async function requireGithubSession(env, cors) {
  const session = await githubSession(env);
  if (session) return { session, error: null };
  return {
    session: null,
    error: githubJson(
      {
        error: "github_not_connected",
        message: "Hubungkan akun GitHub dulu untuk memilih repositori.",
      },
      401,
      cors,
    ),
  };
}

function githubRepoItem(repo) {
  const owner = repo.owner || {};
  return {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    owner: { login: owner.login, avatar_url: owner.avatar_url },
    private: Boolean(repo.private),
    default_branch: repo.default_branch,
    description: repo.description,
    updated_at: repo.updated_at,
    html_url: repo.html_url,
    language: repo.language,
  };
}

async function githubSessionGet(env, cors) {
  const record = await githubSession(env);
  return githubJson(
    {
      connected: Boolean(record),
      login: (record && record.login) || null,
      avatar_url: (record && record.avatar_url) || null,
      scopes: (record && record.scopes) || [],
    },
    200,
    cors,
  );
}

async function githubSessionPost(request, env, cors) {
  if (!env.GITHUB_STORE) {
    return githubJson(
      {
        error: "unknown",
        message: "Penyimpanan GitHub belum dikonfigurasi pada server.",
      },
      503,
      cors,
    );
  }
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return githubJson(
      { error: "invalid_request", message: "Body JSON tidak valid." },
      400,
      cors,
    );
  }
  const token = String((payload && payload.provider_token) || "").trim();
  if (!token) {
    return githubJson(
      {
        error: "invalid_request",
        message: "Token GitHub tidak ditemukan.",
      },
      400,
      cors,
    );
  }
  let response;
  try {
    response = await githubFetch(token, "/user");
  } catch (error) {
    return githubJson(
      {
        error: "github_unreachable",
        message: "Tidak bisa menghubungi GitHub. Coba lagi.",
        detail: String(error),
      },
      502,
      cors,
    );
  }
  if (!response.ok) {
    return githubJson(
      {
        error: "github_token_invalid",
        message: "Token GitHub tidak valid. Coba hubungkan ulang.",
      },
      400,
      cors,
    );
  }
  const profile = await response.json();
  const scopes = (response.headers.get("x-oauth-scopes") || "")
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
  const record = {
    token,
    login: profile.login || null,
    avatar_url: profile.avatar_url || null,
    scopes,
    updated_at: Date.now(),
  };
  try {
    await env.GITHUB_STORE.put(GITHUB_SESSION_KEY, JSON.stringify(record));
  } catch (error) {
    return githubJson(
      {
        error: "unknown",
        message: "Tidak bisa menyimpan koneksi GitHub.",
        detail: String(error),
      },
      500,
      cors,
    );
  }
  return githubJson(
    {
      connected: true,
      login: record.login,
      avatar_url: record.avatar_url,
      scopes,
    },
    200,
    cors,
  );
}

async function githubRepos(env, cors, url) {
  const { session, error } = await requireGithubSession(env, cors);
  if (error) return error;
  const query = (url.searchParams.get("q") || "").trim();
  const page = Math.max(1, Number(url.searchParams.get("page") || 1) || 1);
  const path = query
    ? `/search/repositories?q=${encodeURIComponent(
        `${query} in:name`,
      )}&per_page=30&page=${page}`
    : `/user/repos?per_page=100&page=${page}&sort=updated` +
      "&affiliation=owner,collaborator,organization_member";
  let response;
  try {
    response = await githubFetch(session.token, path);
  } catch (fetchError) {
    return githubJson(
      {
        error: "github_unreachable",
        message: "Tidak bisa menghubungi GitHub. Coba lagi.",
        detail: String(fetchError),
      },
      502,
      cors,
    );
  }
  if (!response.ok) {
    return githubFailure(
      response,
      cors,
      response.headers.get("x-ratelimit-reset"),
      response.headers.get("x-ratelimit-remaining"),
    );
  }
  const payload = await response.json();
  const items = Array.isArray(payload) ? payload : payload.items || [];
  return githubJson(
    {
      items: items.map(githubRepoItem),
      total: Array.isArray(payload) ? null : payload.total_count ?? null,
      has_more: items.length === (query ? 30 : 100),
    },
    200,
    cors,
  );
}

async function githubBranches(env, cors, owner, repo) {
  const { session, error } = await requireGithubSession(env, cors);
  if (error) return error;
  if (!GITHUB_NAME.test(owner) || !GITHUB_NAME.test(repo)) {
    return githubJson(
      { error: "invalid_request", message: "Nama repositori tidak valid." },
      400,
      cors,
    );
  }
  let response;
  try {
    response = await githubFetch(
      session.token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo,
      )}/branches?per_page=100`,
    );
  } catch (fetchError) {
    return githubJson(
      {
        error: "github_unreachable",
        message: "Tidak bisa menghubungi GitHub. Coba lagi.",
        detail: String(fetchError),
      },
      502,
      cors,
    );
  }
  if (!response.ok) {
    return githubFailure(
      response,
      cors,
      response.headers.get("x-ratelimit-reset"),
      response.headers.get("x-ratelimit-remaining"),
    );
  }
  const branches = await response.json();
  return githubJson(
    {
      items: (Array.isArray(branches) ? branches : []).map((branch) => ({
        name: branch.name,
        protected: Boolean(branch.protected),
        sha: (branch.commit && branch.commit.sha) || null,
      })),
    },
    200,
    cors,
  );
}

async function githubTree(env, cors, owner, repo, url) {
  const { session, error } = await requireGithubSession(env, cors);
  if (error) return error;
  const branch = url.searchParams.get("branch") || "";
  if (
    !GITHUB_NAME.test(owner) ||
    !GITHUB_NAME.test(repo) ||
    !validBranch(branch)
  ) {
    return githubJson(
      { error: "invalid_request", message: "Repositori atau branch tidak valid." },
      400,
      cors,
    );
  }
  let response;
  try {
    response = await githubFetch(
      session.token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo,
      )}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    );
  } catch (fetchError) {
    return githubJson(
      {
        error: "github_unreachable",
        message: "Tidak bisa menghubungi GitHub. Coba lagi.",
        detail: String(fetchError),
      },
      502,
      cors,
    );
  }
  if (!response.ok) {
    return githubFailure(
      response,
      cors,
      response.headers.get("x-ratelimit-reset"),
      response.headers.get("x-ratelimit-remaining"),
    );
  }
  const payload = await response.json();
  const tree = Array.isArray(payload.tree) ? payload.tree : [];
  return githubJson(
    {
      items: tree.slice(0, 5000).map((entry) => ({
        path: entry.path,
        type: entry.type,
        size: entry.size ?? null,
      })),
      truncated: Boolean(payload.truncated) || tree.length > 5000,
    },
    200,
    cors,
  );
}

async function githubConversation(request, env, cors, conversationId) {
  if (!env.GITHUB_STORE) {
    return githubJson(
      { error: "unknown", message: "Penyimpanan GitHub belum dikonfigurasi." },
      503,
      cors,
    );
  }
  const key = githubConversationKey(conversationId);
  if (request.method === "GET") {
    const stored = await env.GITHUB_STORE.get(key, "json");
    return githubJson(
      stored || { repository: null, branch: null },
      200,
      cors,
    );
  }
  if (request.method === "DELETE") {
    await env.GITHUB_STORE.delete(key);
    return githubJson({ repository: null, branch: null }, 200, cors);
  }
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return githubJson(
      { error: "invalid_request", message: "Body JSON tidak valid." },
      400,
      cors,
    );
  }
  const repository = (payload && payload.repository) || null;
  const branch = (payload && payload.branch) || null;
  const record = { repository, branch };
  await env.GITHUB_STORE.put(key, JSON.stringify(record));
  return githubJson(record, 200, cors);
}

// Listing, branches and trees all run in the Worker. A checkout cannot: the
// agent server only reads files that exist in the sandbox filesystem, so the
// Worker asks the agent server's own bash endpoint to run `git` inside the
// sandbox and hands back the path it created there.
const CLONE_ROOT = "/tmp/exelyn-repos";
// A checkout is disposable: the launcher re-clones right before every launch.
const CLONE_TTL_MINUTES = 24 * 60;

const shellQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

async function agentBash(env, sandbox, command, timeout) {
  const response = await fetch(
    `${agentBase(env, sandbox)}/api/bash/execute_bash_command`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-api-key": env.AGENT_KEY,
      },
      body: JSON.stringify({ command, timeout }),
      signal: AbortSignal.timeout((timeout + 30) * 1000),
    },
  );
  if (!response.ok) {
    throw new Error(
      `agent bash ${response.status} ${(await response.text()).slice(0, 200)}`,
    );
  }
  return await response.json();
}

// Best effort: the conversation still opens in `path` when this fails.
async function registerWorkspace(env, sandbox, path, name) {
  try {
    await fetch(`${agentBase(env, sandbox)}/api/workspaces`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-api-key": env.AGENT_KEY,
      },
      body: JSON.stringify({
        workspaces: [{ id: crypto.randomUUID().slice(0, 12), name, path }],
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    // The checkout path is passed to the conversation regardless.
  }
}

// Every launch gets its own checkout so two conversations never share a
// working tree (and one conversation cannot reset another's edits).
function cloneKey(owner, repo, branch) {
  const branchSlug = branch.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 60);
  return `${owner}__${repo}__${branchSlug}-${crypto.randomUUID().slice(0, 8)}`;
}

async function githubWorkspace(request, env, cors) {
  if (request.method !== "POST") {
    return githubJson({ error: "method_not_allowed" }, 405, cors);
  }
  const { session, error } = await requireGithubSession(env, cors);
  if (error) return error;

  let payload = {};
  try {
    payload = await request.json();
  } catch {
    // A missing body falls through to the validation below.
  }
  const owner = String(payload.owner || "").trim();
  const repo = String(payload.repo || "").trim();
  const branch = String(payload.branch || "").trim();
  if (
    !GITHUB_NAME.test(owner) ||
    !GITHUB_NAME.test(repo) ||
    !validBranch(branch)
  ) {
    return githubJson(
      { error: "invalid_request", message: "Repositori atau branch tidak valid." },
      400,
      cors,
    );
  }

  let sandbox;
  try {
    sandbox = await ensureSandbox(env);
    await waitUntilReady(env, sandbox);
    await ensureLlmProfile(env, sandbox);
  } catch (sandboxError) {
    return githubJson(
      {
        error: "clone_failed",
        message: "Sandbox agent belum siap. Coba lagi sebentar lagi.",
        detail: String(sandboxError).slice(0, 300),
      },
      503,
      cors,
    );
  }

  const target = `${CLONE_ROOT}/${cloneKey(owner, repo, branch)}`;
  const temporary = `${target}.tmp`;
  const repoUrl = `https://github.com/${owner}/${repo}.git`;

  // GIT_CONFIG_* hands the credential to the git process only: it is never
  // written to .git/config, so a later clone in the sandbox cannot read it.
  const gitEnv = ["GIT_TERMINAL_PROMPT=0"];
  try {
    const credentials = btoa(`x-access-token:${session.token}`);
    gitEnv.push(
      "GIT_CONFIG_COUNT=1",
      `GIT_CONFIG_KEY_0=${shellQuote("http.https://github.com/.extraheader")}`,
      `GIT_CONFIG_VALUE_0=${shellQuote(`AUTHORIZATION: basic ${credentials}`)}`,
    );
  } catch {
    // Without a usable token only public repositories can be cloned.
  }

  const command = [
    "set -e",
    `mkdir -p ${shellQuote(CLONE_ROOT)}`,
    `find ${shellQuote(CLONE_ROOT)} -mindepth 1 -maxdepth 1 -type d -mmin +${CLONE_TTL_MINUTES} -exec rm -rf {} + 2>/dev/null || true`,
    `rm -rf ${shellQuote(temporary)}`,
    [
      ...gitEnv,
      "git clone --depth 1 --single-branch",
      `--branch ${shellQuote(branch)}`,
      shellQuote(repoUrl),
      shellQuote(temporary),
    ].join(" "),
    `rm -rf ${shellQuote(target)}`,
    `mv ${shellQuote(temporary)} ${shellQuote(target)}`,
  ].join("\n");

  let result;
  try {
    result = await agentBash(env, sandbox, command, 300);
  } catch (cloneError) {
    return githubJson(
      {
        error: "clone_failed",
        message:
          "Gagal clone repositori. Pastikan akses dan branch masih tersedia.",
        detail: String(cloneError).slice(0, 300),
      },
      502,
      cors,
    );
  }

  const exitCode = Number(result && result.exit_code);
  if (!Number.isFinite(exitCode) || exitCode !== 0) {
    const lines = `${(result && result.stderr) || ""}\n${
      (result && result.stdout) || ""
    }`
      .trim()
      .split("\n")
      .filter(Boolean);
    return githubJson(
      {
        error: "clone_failed",
        message:
          "Gagal clone repositori. Pastikan akses dan branch masih tersedia.",
        detail: (lines[lines.length - 1] || "").slice(0, 300),
      },
      502,
      cors,
    );
  }

  const fullName = `${owner}/${repo}`;
  await registerWorkspace(env, sandbox, target, `${fullName} (${branch})`);
  return githubJson(
    { working_dir: target, full_name: fullName, branch },
    200,
    cors,
  );
}

async function handleGithub(request, env, cors, path, url) {
  const method = request.method;

  if (path === "/api/github/session") {
    if (method === "GET") return await githubSessionGet(env, cors);
    if (method === "POST") return await githubSessionPost(request, env, cors);
    if (method === "DELETE") {
      if (env.GITHUB_STORE) await env.GITHUB_STORE.delete(GITHUB_SESSION_KEY);
      return new Response(null, { status: 204, headers: cors });
    }
    return jsonResponse({ error: "method_not_allowed" }, 405, cors);
  }

  if (path === "/api/github/repos") {
    return await githubRepos(env, cors, url);
  }

  if (path === "/api/github/workspaces") {
    return await githubWorkspace(request, env, cors);
  }

  const repoMatch = path.match(
    /^\/api\/github\/repos\/([^/]+)\/([^/]+)\/(branches|tree)$/,
  );
  if (repoMatch) {
    const owner = decodeURIComponent(repoMatch[1]);
    const repo = decodeURIComponent(repoMatch[2]);
    if (repoMatch[3] === "branches") return await githubBranches(env, cors, owner, repo);
    return await githubTree(env, cors, owner, repo, url);
  }

  const conversationMatch = path.match(
    /^\/api\/github\/conversations\/([^/]+)$/,
  );
  if (conversationMatch) {
    const conversationId = decodeURIComponent(conversationMatch[1]);
    if (!GITHUB_CONVERSATION.test(conversationId)) {
      return githubJson(
        { error: "invalid_request", message: "ID percakapan tidak valid." },
        400,
        cors,
      );
    }
    return await githubConversation(request, env, cors, conversationId);
  }

  return jsonResponse({ error: "not_found" }, 404, cors);
}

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
