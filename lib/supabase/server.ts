// Server-side Supabase helpers for the EXELYN API routes.
// The service role key never reaches the browser.

export interface SupabaseUser {
  id: string;
}

const trim = (value: string | undefined) => (value ?? "").replace(/\/+$/, "");

export function supabaseUrl(): string {
  return trim(
    process.env.SUPABASE_URL ??
      process.env.VITE_SUPABASE_URL ??
      process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
}

export function supabaseAnonKey(): string {
  return (
    process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? ""
  );
}

export function supabaseServiceRoleKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

export function isServerSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseServiceRoleKey());
}

/** Verify the caller's Supabase access token and return the user id. */
export async function requireUser(req: {
  headers?: Record<string, string | string[] | undefined>;
}): Promise<SupabaseUser | null> {
  const header = String(req.headers?.authorization ?? "");
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;

  const response = await fetch(`${supabaseUrl()}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey(),
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) return null;

  const user = (await response.json().catch(() => null)) as {
    id?: unknown;
  } | null;
  return typeof user?.id === "string" ? { id: user.id } : null;
}

/** REST call with the service role key; bypasses RLS by design. */
export async function serviceFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const key = supabaseServiceRoleKey();
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  return fetch(`${supabaseUrl()}/rest/v1${path}`, { ...init, headers });
}
