import { serviceFetch } from "../supabase/server.js";
import {
  generatePortalKey,
  generateUserCode,
  hashPortalKey,
  maskPortalKey,
  PORTAL_DEVICE_TTL_SECONDS,
  PORTAL_MAX_KEYS_PER_USER,
} from "./core.js";

export interface PortalApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  last_used_at: string | null;
  created_at: string;
  is_active: boolean;
}

export interface DeviceAuthCodeRow {
  id: string;
  device_code: string;
  user_code: string;
  client_name: string;
  user_id: string | null;
  generated_api_key: string | null;
  status: "pending" | "approved" | "denied" | "expired";
  expires_at: string;
  created_at: string;
  approved_at: string | null;
}

export interface PortalUsageRow {
  user_id: string;
  period: string;
  request_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  updated_at: string;
}

export interface PortalUsage {
  period: string;
  requestCount: number;
  limit: number;
}

const q = (value: string) => encodeURIComponent(value);

async function rows<T>(response: Response): Promise<T[]> {
  if (!response.ok) {
    throw new Error(`Supabase ${response.status}`);
  }
  return (await response.json()) as T[];
}

export async function findPortalApiKeyByHash(
  hash: string,
): Promise<PortalApiKeyRow | null> {
  const response = await serviceFetch(
    `/exelyn_portal_api_keys?key_hash=eq.${q(hash)}&is_active=eq.true&select=*&limit=1`,
  );
  const [row] = await rows<PortalApiKeyRow>(response);
  return row ?? null;
}

export async function touchPortalApiKey(id: string): Promise<void> {
  await serviceFetch(`/exelyn_portal_api_keys?id=eq.${q(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ last_used_at: new Date().toISOString() }),
  });
}

export async function listPortalApiKeys(
  userId: string,
): Promise<PortalApiKeyRow[]> {
  const response = await serviceFetch(
    `/exelyn_portal_api_keys?user_id=eq.${q(userId)}&select=*&order=created_at.desc`,
  );
  return rows<PortalApiKeyRow>(response);
}

export async function createPortalApiKey(
  userId: string,
  name: string,
): Promise<{ key: string; row: PortalApiKeyRow }> {
  const existing = await listPortalApiKeys(userId);
  if (
    existing.filter((row) => row.is_active).length >= PORTAL_MAX_KEYS_PER_USER
  ) {
    throw new Error("key_limit_reached");
  }
  const key = generatePortalKey();
  const response = await serviceFetch("/exelyn_portal_api_keys", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: userId,
      name,
      key_prefix: maskPortalKey(key),
      key_hash: hashPortalKey(key),
    }),
  });
  const [row] = await rows<PortalApiKeyRow>(response);
  if (!row) throw new Error("key_insert_failed");
  return { key, row };
}

export async function revokePortalApiKey(
  userId: string,
  id: string,
): Promise<PortalApiKeyRow | null> {
  const response = await serviceFetch(
    `/exelyn_portal_api_keys?id=eq.${q(id)}&user_id=eq.${q(userId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ is_active: false }),
    },
  );
  const [row] = await rows<PortalApiKeyRow>(response);
  return row ?? null;
}

export async function clearExpiredDeviceKeys(): Promise<void> {
  const now = encodeURIComponent(new Date().toISOString());
  await serviceFetch(
    `/exelyn_device_auth_codes?expires_at=lt.${now}&generated_api_key=not.is.null`,
    {
      method: "PATCH",
      body: JSON.stringify({ generated_api_key: null, status: "expired" }),
    },
  );
}

export async function insertDeviceAuthCode(input: {
  deviceCode: string;
  clientName: string;
}): Promise<DeviceAuthCodeRow> {
  await clearExpiredDeviceKeys().catch(() => undefined);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const userCode = generateUserCode();
    const response = await serviceFetch("/exelyn_device_auth_codes", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        device_code: input.deviceCode,
        user_code: userCode,
        client_name: input.clientName,
        expires_at: new Date(
          Date.now() + PORTAL_DEVICE_TTL_SECONDS * 1000,
        ).toISOString(),
      }),
    });
    if (response.status === 409) continue;
    const [row] = await rows<DeviceAuthCodeRow>(response);
    if (row) return row;
  }
  throw new Error("device_code_insert_failed");
}

export async function findDeviceAuthCodeByUserCode(
  userCode: string,
): Promise<DeviceAuthCodeRow | null> {
  const response = await serviceFetch(
    `/exelyn_device_auth_codes?user_code=eq.${q(userCode)}&select=*&limit=1`,
  );
  const [row] = await rows<DeviceAuthCodeRow>(response);
  return row ?? null;
}

export async function findDeviceAuthCodeByDeviceCode(
  deviceCode: string,
): Promise<DeviceAuthCodeRow | null> {
  const response = await serviceFetch(
    `/exelyn_device_auth_codes?device_code=eq.${q(deviceCode)}&select=*&limit=1`,
  );
  const [row] = await rows<DeviceAuthCodeRow>(response);
  return row ?? null;
}

export async function markDeviceAuthCode(
  id: string,
  patch: Partial<
    Pick<
      DeviceAuthCodeRow,
      "status" | "user_id" | "generated_api_key" | "approved_at"
    >
  >,
  expectedStatus?: DeviceAuthCodeRow["status"],
): Promise<DeviceAuthCodeRow | null> {
  const filter = expectedStatus ? `&status=eq.${q(expectedStatus)}` : "";
  const response = await serviceFetch(
    `/exelyn_device_auth_codes?id=eq.${q(id)}${filter}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(patch),
    },
  );
  const [row] = await rows<DeviceAuthCodeRow>(response);
  return row ?? null;
}

/**
 * Atomically take the one-time key from an approved device code. A concurrent
 * poll that loses the race gets null and must report an expired grant.
 */
export async function consumeDeviceAuthKey(
  id: string,
  key: string,
): Promise<DeviceAuthCodeRow | null> {
  const response = await serviceFetch(
    `/exelyn_device_auth_codes?id=eq.${q(id)}&status=eq.approved&generated_api_key=eq.${q(key)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ generated_api_key: null, status: "expired" }),
    },
  );
  const [row] = await rows<DeviceAuthCodeRow>(response);
  return row ?? null;
}

export async function consumePortalQuota(
  userId: string,
  limit: number,
): Promise<{ allowed: boolean; used: number; period: string }> {
  const response = await serviceFetch("/rpc/exelyn_portal_consume", {
    method: "POST",
    body: JSON.stringify({ p_user_id: userId, p_limit: limit }),
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}`);
  const data = (await response.json()) as
    | Array<{ allowed: boolean; used: number; period: string }>
    | { allowed: boolean; used: number; period: string };
  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    used: Number(row?.used ?? 0),
    period: String(row?.period ?? ""),
  };
}

export async function getPortalUsage(
  userId: string,
  period: string,
): Promise<number> {
  const response = await serviceFetch(
    `/exelyn_portal_usage?user_id=eq.${q(userId)}&period=eq.${q(period)}&select=request_count&limit=1`,
  );
  const [row] = await rows<{ request_count: number }>(response);
  return Number(row?.request_count ?? 0);
}
