import { EXELYN_BACKEND_URL, EXELYN_SESSION_API_KEY } from "./config";

/**
 * EXELYN's GitHub endpoints live on the Space proxy in front of the agent
 * server. Every call carries the Supabase access token; the backend exchanges
 * it for the GitHub token it stored at OAuth time, so the browser never holds
 * a GitHub credential after the sign-in redirect.
 */

export interface ExelynGithubSession {
  connected: boolean;
  login: string | null;
  avatar_url: string | null;
  scopes: string[];
}

export interface ExelynGithubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string; avatar_url: string | null };
  private: boolean;
  default_branch: string;
  description: string | null;
  updated_at: string | null;
  html_url: string;
  language: string | null;
}

export interface ExelynGithubBranch {
  name: string;
  protected: boolean;
  sha: string | null;
}

export interface ExelynGithubTreeEntry {
  path: string;
  type: string;
  size: number | null;
}

export interface ExelynGithubRepoSelection {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  branch: string;
  workingDir?: string;
}

export interface ExelynGithubCloneResult {
  working_dir: string;
  full_name: string;
  branch: string;
}

export interface ExelynGithubConversationSelection {
  repository: {
    owner: string;
    name: string;
    full_name: string;
    default_branch: string;
  } | null;
  branch: string | null;
}

export interface ExelynGithubPage<T> {
  items: T[];
  total?: number | null;
  has_more?: boolean;
}

export type ExelynGithubErrorCode =
  | "not_authenticated"
  | "github_not_connected"
  | "github_token_invalid"
  | "github_rate_limited"
  | "github_forbidden"
  | "github_unreachable"
  | "clone_failed"
  | "invalid_request"
  | "unknown";

export class ExelynGithubError extends Error {
  readonly status: number;

  readonly code: ExelynGithubErrorCode;

  readonly resetAt: number | null;

  constructor(
    message: string,
    status: number,
    code: ExelynGithubErrorCode = "unknown",
    resetAt: number | null = null,
  ) {
    super(message);
    this.name = "ExelynGithubError";
    this.status = status;
    this.code = code;
    this.resetAt = resetAt;
  }
}

interface ErrorPayload {
  error?: string;
  message?: string;
  reset_at?: number | null;
}

async function githubRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    // The control plane owns these routes; they are not part of the typed
    // agent-server surface.
    response = await fetch(`${EXELYN_BACKEND_URL}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
        // The control plane guards every route with the session key; the
        // GitHub routes are served by the Worker itself, not the agent server.
        ...(EXELYN_SESSION_API_KEY
          ? { "x-session-api-key": EXELYN_SESSION_API_KEY }
          : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ExelynGithubError(
      "Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.",
      0,
      "github_unreachable",
    );
  }

  const payload = (await response.json().catch(() => null)) as
    T | ErrorPayload | null;

  if (!response.ok) {
    const error = (payload ?? {}) as ErrorPayload;
    throw new ExelynGithubError(
      error.message ?? `Permintaan GitHub gagal (${response.status}).`,
      response.status,
      (error.error as ExelynGithubErrorCode | undefined) ?? "unknown",
      error.reset_at ?? null,
    );
  }

  if (response.status === 204) return undefined as T;

  if (payload === null) {
    throw new ExelynGithubError(
      "Server mengembalikan respons kosong.",
      response.status,
    );
  }

  return payload as T;
}

const repoPath = (owner: string, repo: string) =>
  `/api/github/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

export function getGithubSession(
  accessToken: string,
): Promise<ExelynGithubSession> {
  return githubRequest<ExelynGithubSession>(accessToken, "/api/github/session");
}

export function saveGithubToken(
  accessToken: string,
  providerToken: string,
): Promise<ExelynGithubSession> {
  return githubRequest<ExelynGithubSession>(
    accessToken,
    "/api/github/session",
    {
      method: "POST",
      body: JSON.stringify({ provider_token: providerToken }),
    },
  );
}

export function clearGithubSession(accessToken: string): Promise<void> {
  return githubRequest<void>(accessToken, "/api/github/session", {
    method: "DELETE",
  });
}

export function listGithubRepos(
  accessToken: string,
  query = "",
  page = 1,
): Promise<ExelynGithubPage<ExelynGithubRepo>> {
  const params = new URLSearchParams({ page: String(page) });
  if (query.trim()) params.set("q", query.trim());
  return githubRequest<ExelynGithubPage<ExelynGithubRepo>>(
    accessToken,
    `/api/github/repos?${params.toString()}`,
  );
}

export function listGithubBranches(
  accessToken: string,
  owner: string,
  repo: string,
): Promise<ExelynGithubPage<ExelynGithubBranch>> {
  return githubRequest<ExelynGithubPage<ExelynGithubBranch>>(
    accessToken,
    `${repoPath(owner, repo)}/branches`,
  );
}

export function getGithubTree(
  accessToken: string,
  owner: string,
  repo: string,
  branch: string,
): Promise<{ items: ExelynGithubTreeEntry[]; truncated: boolean }> {
  const params = new URLSearchParams({ branch });
  return githubRequest(
    accessToken,
    `${repoPath(owner, repo)}/tree?${params.toString()}`,
  );
}

export function cloneGithubRepo(
  accessToken: string,
  selection: Pick<ExelynGithubRepoSelection, "owner" | "name" | "branch">,
): Promise<ExelynGithubCloneResult> {
  return githubRequest<ExelynGithubCloneResult>(
    accessToken,
    "/api/github/workspaces",
    {
      method: "POST",
      body: JSON.stringify({
        owner: selection.owner,
        repo: selection.name,
        branch: selection.branch,
      }),
    },
  );
}

export function getGithubConversationSelection(
  accessToken: string,
  conversationId: string,
): Promise<ExelynGithubConversationSelection> {
  return githubRequest<ExelynGithubConversationSelection>(
    accessToken,
    `/api/github/conversations/${encodeURIComponent(conversationId)}`,
  );
}

export function saveGithubConversationSelection(
  accessToken: string,
  conversationId: string,
  selection: ExelynGithubRepoSelection,
): Promise<ExelynGithubConversationSelection> {
  return githubRequest<ExelynGithubConversationSelection>(
    accessToken,
    `/api/github/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: "PUT",
      body: JSON.stringify({
        repository: {
          owner: selection.owner,
          name: selection.name,
          full_name: selection.fullName,
          default_branch: selection.defaultBranch,
        },
        branch: selection.branch,
      }),
    },
  );
}

export function deleteGithubConversationSelection(
  accessToken: string,
  conversationId: string,
): Promise<ExelynGithubConversationSelection> {
  return githubRequest<ExelynGithubConversationSelection>(
    accessToken,
    `/api/github/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
}
