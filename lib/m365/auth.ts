// Server-side only: Microsoft 365 token management for EXELYN AI.
// Tokens are stored in Supabase `public.user_integrations` and refreshed on demand.

const supabaseUrl = (): string =>
  (process.env.NEXT_PUBLIC_SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    (import.meta as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL ??
    "").replace(/\/$/, "");

const serviceRoleKey = (): string =>
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const azureClientId = (): string => process.env.AZURE_CLIENT_ID ?? "";
const azureClientSecret = (): string => process.env.AZURE_CLIENT_SECRET ?? "";
const azureTenant = (): string => process.env.AZURE_TENANT_ID ?? "common";

export interface M365Integration {
  user_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  scopes: string | null;
}

async function supabaseRequest(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = `${supabaseUrl()}/rest/v1${path}`;
  const headers: Record<string, string> = {
    apikey: serviceRoleKey(),
    Authorization: `Bearer ${serviceRoleKey()}`,
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  return fetch(url, { ...init, headers });
}

export async function getIntegration(
  userId: string,
): Promise<M365Integration | null> {
  const res = await supabaseRequest(
    `/user_integrations?user_id=eq.${encodeURIComponent(userId)}&select=*`,
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as M365Integration[];
  return rows[0] ?? null;
}

export async function upsertIntegration(
  row: Omit<M365Integration, "scopes"> & { scopes?: string | null },
): Promise<void> {
  await supabaseRequest("/user_integrations", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify(row),
  });
}

export async function getValidM365Token(userId: string): Promise<string> {
  const integration = await getIntegration(userId);
  if (!integration) throw new Error("Microsoft 365 is not linked");

  const expiresAt = new Date(integration.expires_at).getTime();
  if (expiresAt - Date.now() > 60_000) {
    return integration.access_token;
  }

  // Refresh
  const body = new URLSearchParams({
    client_id: azureClientId(),
    client_secret: azureClientSecret(),
    grant_type: "refresh_token",
    refresh_token: integration.refresh_token,
    scope: integration.scopes ?? "",
  });
  const res = await fetch(
    `https://login.microsoftonline.com/${azureTenant()}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
  );
  if (!res.ok) {
    throw new Error(`Failed to refresh M365 token: ${res.status}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };
  await upsertIntegration({
    user_id: userId,
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? integration.refresh_token,
    expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    scopes: integration.scopes,
  });
  return data.access_token;
}
