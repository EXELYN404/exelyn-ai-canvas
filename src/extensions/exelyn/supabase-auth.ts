import {
  EXELYN_SUPABASE_ANON_KEY,
  EXELYN_SUPABASE_URL,
  isSupabaseConfigured,
} from "./config";
import { clearGithubSession } from "./github-api";

export interface ExelynUser {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
}

export interface ExelynSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: ExelynUser;
}

const STORAGE_KEY = "exelyn.session.v1";
const listeners = new Set<(session: ExelynSession | null) => void>();

let current: ExelynSession | null = null;

let pendingGithubToken: string | null = null;
let pendingGithubTokenAt = 0;

export function takePendingGithubProviderToken(): string | null {
  if (!pendingGithubToken) return null;
  const token = pendingGithubToken;
  const issuedAt = pendingGithubTokenAt;
  pendingGithubToken = null;
  pendingGithubTokenAt = 0;
  if (Date.now() - issuedAt > 120_000) return null;
  return token;
}

const readStored = (): ExelynSession | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ExelynSession) : null;
  } catch {
    return null;
  }
};

const writeStored = (session: ExelynSession | null) => {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode: the session lives for the tab only.
  }
};

const emit = (session: ExelynSession | null) => {
  current = session;
  for (const listener of listeners) listener(session);
};

interface SupabaseUserPayload {
  id: string;
  email?: string | null;
  user_metadata?: { full_name?: string; name?: string; avatar_url?: string };
}

const toSession = (payload: {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: SupabaseUserPayload;
}): ExelynSession => ({
  accessToken: payload.access_token,
  refreshToken: payload.refresh_token,
  expiresAt: Date.now() + payload.expires_in * 1000,
  user: {
    id: payload.user.id,
    email: payload.user.email ?? null,
    name:
      payload.user.user_metadata?.full_name ??
      payload.user.user_metadata?.name ??
      null,
    avatarUrl: payload.user.user_metadata?.avatar_url ?? null,
  },
});

const authUrl = (path: string) => `${EXELYN_SUPABASE_URL}/auth/v1${path}`;

const AUTH_ERROR_MESSAGES: Array<{ match: RegExp; message: string }> = [
  {
    match: /invalid login credentials/i,
    message: "Email atau password salah.",
  },
  {
    match: /already registered|already exists|user already/i,
    message: "Email ini sudah terdaftar. Silakan masuk.",
  },
  {
    match: /password should be at least|password.*too short/i,
    message: "Password minimal 6 karakter.",
  },
  {
    match: /email not confirmed/i,
    message: "Email belum dikonfirmasi. Coba masuk lagi.",
  },
  {
    match: /rate limit|too many|only request this after/i,
    message: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.",
  },
  {
    match: /invalid email|email address.*invalid/i,
    message: "Format email tidak valid.",
  },
  {
    match: /signups? not allowed|signup is disabled/i,
    message: "Pendaftaran sedang dinonaktifkan.",
  },
  {
    match: /provider is not enabled|unsupported provider/i,
    message:
      "Provider Microsoft 365 (Azure) belum diaktifkan di Supabase. Aktifkan provider Azure di dashboard Supabase (Authentication → Providers → Azure) lalu coba lagi.",
  },
];

export function describeAuthError(raw: string | null | undefined): string {
  const text = (raw ?? "").trim();
  if (!text) return "Login gagal. Coba lagi.";
  return (
    AUTH_ERROR_MESSAGES.find((entry) => entry.match.test(text))?.message ?? text
  );
}

async function readAuthError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as Record<string, unknown>;
    const raw =
      body.msg ??
      body.error_description ??
      body.message ??
      body.error ??
      (typeof body.error === "object" ? JSON.stringify(body.error) : undefined);
    return typeof raw === "string" && raw.trim()
      ? describeAuthError(raw)
      : fallback;
  } catch {
    return fallback;
  }
}

export function signInWithGitHub(nextPath = "/conversations") {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  const redirectTo = new URL(nextPath, window.location.origin).toString();
  const url = new URL(authUrl("/authorize"));
  url.searchParams.set("provider", "github");
  url.searchParams.set("redirect_to", redirectTo);
  url.searchParams.set("scopes", "repo,read:user,user:email");
  window.location.assign(url.toString());
}

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<ExelynSession> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  const response = await fetch(authUrl("/token?grant_type=password"), {
    method: "POST",
    headers: {
      apikey: EXELYN_SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(
      await readAuthError(response, "Email atau password salah."),
    );
  }
  const session = toSession(await response.json());
  writeStored(session);
  emit(session);
  return session;
}

export async function signUpWithPassword(
  email: string,
  password: string,
  name?: string,
): Promise<ExelynSession | null> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  const response = await fetch(authUrl("/signup"), {
    method: "POST",
    headers: {
      apikey: EXELYN_SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      data: name?.trim() ? { full_name: name.trim() } : undefined,
    }),
  });
  if (!response.ok) {
    throw new Error(
      await readAuthError(response, "Tidak bisa membuat akun. Coba lagi."),
    );
  }
  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: SupabaseUserPayload;
  };
  if (payload.access_token && payload.refresh_token && payload.user) {
    const session = toSession({
      access_token: payload.access_token,
      refresh_token: payload.refresh_token,
      expires_in: payload.expires_in ?? 3600,
      user: payload.user,
    });
    writeStored(session);
    emit(session);
    return session;
  }
  return signInWithPassword(email, password);
}

export async function completeOAuthRedirect(): Promise<ExelynSession | null> {
  const hash = window.location.hash.replace(/^#/, "");
  if (hash.includes("error=")) {
    const params = new URLSearchParams(hash);
    const desc =
      params.get("error_description") ??
      params.get("error") ??
      "Login gagal.";
    window.history.replaceState(null, "", window.location.pathname);
    try {
      window.alert(describeAuthError(decodeURIComponent(desc.replace(/\+/g, " "))));
    } catch {
      window.alert(desc);
    }
    return null;
  }
  if (!hash.includes("access_token=")) return null;
  const params = new URLSearchParams(hash);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const expiresIn = Number(params.get("expires_in") ?? 3600);
  const providerToken = params.get("provider_token");
  if (!accessToken || !refreshToken) return null;

  window.history.replaceState(null, "", window.location.pathname);
  const response = await fetch(authUrl("/user"), {
    headers: {
      apikey: EXELYN_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) return null;
  const user = (await response.json()) as SupabaseUserPayload;
  const session = toSession({
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: expiresIn,
    user,
  });
  writeStored(session);
  emit(session);
  if (providerToken) {
    pendingGithubToken = providerToken;
    pendingGithubTokenAt = Date.now();
  }
  return session;
}

export async function refreshSession(): Promise<ExelynSession | null> {
  const session = current ?? readStored();
  if (!session?.refreshToken) return null;
  const response = await fetch(authUrl("/token?grant_type=refresh_token"), {
    method: "POST",
    headers: {
      apikey: EXELYN_SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });
  if (!response.ok) {
    return session;
  }
  const next = toSession(await response.json());
  writeStored(next);
  emit(next);
  return next;
}

export async function signOut() {
  const session = current ?? readStored();
  writeStored(null);
  emit(null);
  if (!session) return;
  try {
    await clearGithubSession(session.accessToken);
  } catch {
    // Best effort: the local session is already cleared.
  }
  try {
    await fetch(authUrl("/logout"), {
      method: "POST",
      headers: {
        apikey: EXELYN_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.accessToken}`,
      },
    });
  } catch {
    // Best effort: the local session is already cleared.
  }
}

export function signInWithMicrosoft(nextPath = "/conversations") {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  const redirectTo = new URL(nextPath, window.location.origin).toString();
  const url = new URL(authUrl("/authorize"));
  url.searchParams.set("provider", "azure");
  url.searchParams.set("redirect_to", redirectTo);
  url.searchParams.set(
    "scopes",
    "offline_access User.Read Files.ReadWrite Sites.ReadWrite.All Mail.ReadWrite Calendars.ReadWrite",
  );
  window.location.assign(url.toString());
}

export function getSession(): ExelynSession | null {
  return current ?? readStored();
}

export async function getAccessToken(): Promise<string | null> {
  const session = getSession();
  if (!session) return null;
  if (session.expiresAt - Date.now() < 60_000) {
    try {
      const refreshed = await refreshSession();
      return refreshed?.accessToken ?? session.accessToken;
    } catch {
      return session.accessToken;
    }
  }
  return session.accessToken;
}

export function onSessionChange(
  listener: (session: ExelynSession | null) => void,
) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function initExelynSession(): Promise<ExelynSession | null> {
  if (!isSupabaseConfigured) return null;
  const fromRedirect = await completeOAuthRedirect().catch(() => null);
  if (fromRedirect) return fromRedirect;
  const stored = readStored();
  if (!stored) return null;
  current = stored;
  if (stored.expiresAt - Date.now() < 60_000) return refreshSession();
  return stored;
}
