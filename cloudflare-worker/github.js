/**
 * GitHub repository context for the EXELYN control plane.
 *
 * Canvas links GitHub with the OAuth provider token Supabase returns, then
 * lists repositories, branches and trees, remembers the repository of a
 * conversation, and clones a checkout inside the sandbox. None of that is
 * part of the agent-server surface, so the Worker owns it here; worker.js
 * only routes /api/github/* to `handleGithub`.
 */

import {
  agentBase,
  ensureLlmProfile,
  ensureSandbox,
  waitUntilReady,
} from "./sandbox.js";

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
    return githubJson({ error: "method_not_allowed" }, 405, cors);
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

  return githubJson({ error: "not_found" }, 404, cors);
}

export { handleGithub };
