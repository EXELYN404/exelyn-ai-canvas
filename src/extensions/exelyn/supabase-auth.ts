import {
  EXELYN_SUPABASE_ANON_KEY,
  EXELYN_SUPABASE_URL,
  isSupabaseConfigured,
} from "./config";

/**
 * Supabase Auth over its REST API.
 *
 * The canvas ships as a static SPA on Vercel, so a session is nothing but an
 * access/refresh token pair plus the user record: keeping it in localStorage
 * and calling `/auth/v1/*` directly avoids pulling the Supabase SDK (and its
 * ~120 kB) into the bundle.
 */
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

/** Full-page redirect to Supabase's GitHub provider. */
export function signInWithGitHub(redirectTo = window.location.origin) {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  const url = new URL(authUrl("/authorize"));
  url.searchParams.set("provider", "github");
  url.searchParams.set("redirect_to", redirectTo);
  window.location.assign(url.toString());
}

/** Picks `#access_token=...&refresh_token=...` up after the OAuth round trip. */
export async function completeOAuthRedirect(): Promise<ExelynSession | null> {
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash.includes("access_token=")) return null;
  const params = new URLSearchParams(hash);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const expiresIn = Number(params.get("expires_in") ?? 3600);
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
    await signOut();
    return null;
  }
  const next = toSession(await response.json());
  writeStored(next);
  emit(next);
  return next;
}

export async function signOut() {
  const session = current ?? readStored();
  if (session) {
    void fetch(authUrl("/logout"), {
      method: "POST",
      headers: {
        apikey: EXELYN_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.accessToken}`,
      },
    }).catch(() => undefined);
  }
  writeStored(null);
  emit(null);
}

export function getSession(): ExelynSession | null {
  return current ?? readStored();
}

/** Bearer token for PostgREST calls, refreshed when it is within a minute of expiry. */
export async function getAccessToken(): Promise<string | null> {
  const session = getSession();
  if (!session) return null;
  if (session.expiresAt - Date.now() < 60_000) {
    const refreshed = await refreshSession();
    return refreshed?.accessToken ?? session.accessToken;
  }
  return session.accessToken;
}

export function onSessionChange(
  listener: (session: ExelynSession | null) => void,
) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Restores a stored session and finishes an OAuth redirect if one is pending. */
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
