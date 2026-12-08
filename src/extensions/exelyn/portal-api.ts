/* eslint-disable local/no-direct-agent-server-fetch -- EXELYN Portal uses same-origin Vercel routes, not the Agent Server client. */
export interface PortalKeyRecord {
  id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  created_at: string;
  is_active: boolean;
}

export interface PortalUsage {
  period: string;
  request_count: number;
  limit: number;
}

export interface PortalModel {
  id: string;
  object?: string;
  owned_by?: string;
  upstream?: string;
}

export interface PortalKeysResponse {
  keys: PortalKeyRecord[];
  usage: PortalUsage;
}

export interface PortalConfigResponse {
  base_url: string;
  models: PortalModel[];
  default_model: string | null;
  models_error: boolean;
  usage: PortalUsage;
}

export interface PortalCreateKeyResponse {
  key: string;
  record: PortalKeyRecord;
  usage: PortalUsage;
}

export interface DeviceCodeInfo {
  user_code: string;
  client_name: string;
  status: "pending" | "approved" | "denied" | "expired";
  expires_at: string;
}

export interface DeviceApproveResponse {
  status: "approved" | "denied";
  client_name?: string;
  key_prefix?: string;
  already_approved?: boolean;
}

function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const candidate = body as { error?: unknown; message?: unknown };
    if (typeof candidate.error === "string") return candidate.error;
    if (candidate.error && typeof candidate.error === "object") {
      const nested = candidate.error as { message?: unknown };
      if (typeof nested.message === "string") return nested.message;
    }
    if (typeof candidate.message === "string") return candidate.message;
  }
  return `HTTP ${status}`;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) throw new Error(errorMessage(body, response.status));
  return body as T;
}

function authHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
}

export async function listPortalKeys(
  accessToken: string,
): Promise<PortalKeysResponse> {
  return readJson(
    await fetch("/api/portal/keys", { headers: authHeaders(accessToken) }),
  );
}

export async function createPortalKey(
  accessToken: string,
  name: string,
): Promise<PortalCreateKeyResponse> {
  return readJson(
    await fetch("/api/portal/keys", {
      method: "POST",
      headers: authHeaders(accessToken),
      body: JSON.stringify({ name }),
    }),
  );
}

export async function revokePortalKey(
  accessToken: string,
  id: string,
): Promise<void> {
  await readJson(
    await fetch(`/api/portal/keys?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(accessToken),
    }),
  );
}

export async function getPortalConfig(
  accessToken: string,
): Promise<PortalConfigResponse> {
  return readJson(
    await fetch("/api/portal/config", { headers: authHeaders(accessToken) }),
  );
}

export async function lookupDeviceCode(
  userCode: string,
): Promise<DeviceCodeInfo> {
  return readJson(
    await fetch(
      `/api/auth/device/code?userCode=${encodeURIComponent(userCode)}`,
    ),
  );
}

export async function approveDeviceCode(
  accessToken: string,
  userCode: string,
  action: "approve" | "deny",
): Promise<DeviceApproveResponse> {
  return readJson(
    await fetch("/api/auth/device/approve", {
      method: "POST",
      headers: authHeaders(accessToken),
      body: JSON.stringify({ userCode, action }),
    }),
  );
}

export function normalizeDeviceCode(value: string): string | null {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith("EXLN") ? compact.slice(4) : compact;
  return /^[A-Z0-9]{4}$/.test(body) ? `EXLN-${body}` : null;
}
