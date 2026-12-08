import { isServerSupabaseConfigured } from "../../../lib/supabase/server.js";
import {
  PORTAL_DEVICE_POLL_INTERVAL_SECONDS,
  PORTAL_DEVICE_TTL_SECONDS,
  generateDeviceCode,
  normalizeUserCode,
  requestOrigin,
  sanitizeClientName,
} from "../../../lib/portal/core.js";
import {
  applyPortalCors,
  portalJson,
  readPortalBody,
} from "../../../lib/portal/http.js";
import {
  findDeviceAuthCodeByUserCode,
  insertDeviceAuthCode,
  markDeviceAuthCode,
} from "../../../lib/portal/store.js";

export const config = { maxDuration: 15 };

function deviceStatus(row: { status: string; expires_at: string }): string {
  if (row.status === "pending" && Date.parse(row.expires_at) <= Date.now()) {
    return "expired";
  }
  return row.status;
}

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    applyPortalCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!isServerSupabaseConfigured()) {
    portalJson(res, 503, { error: "Portal storage is not configured" });
    return;
  }

  if (req.method === "GET") {
    const userCode = normalizeUserCode(
      req.query?.userCode ?? req.query?.user_code,
    );
    if (!userCode) {
      portalJson(res, 400, { error: "invalid_user_code" });
      return;
    }
    const row = await findDeviceAuthCodeByUserCode(userCode);
    if (!row) {
      portalJson(res, 404, { error: "not_found" });
      return;
    }
    const status = deviceStatus(row);
    if (status === "expired" && row.status === "pending") {
      await markDeviceAuthCode(row.id, { status: "expired" }).catch(
        () => undefined,
      );
    }
    portalJson(res, 200, {
      user_code: row.user_code,
      client_name: row.client_name,
      status,
      expires_at: row.expires_at,
    });
    return;
  }

  if (req.method !== "POST") {
    portalJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  const body = readPortalBody(req);
  const clientName = sanitizeClientName(body.clientName ?? body.client_name);
  const origin = requestOrigin(req);
  try {
    const row = await insertDeviceAuthCode({
      deviceCode: generateDeviceCode(),
      clientName,
    });
    const verificationUri = `${origin}/connect?code=${encodeURIComponent(row.user_code)}`;
    portalJson(res, 200, {
      device_code: row.device_code,
      user_code: row.user_code,
      verification_uri: verificationUri,
      verification_uri_complete: verificationUri,
      expires_in: PORTAL_DEVICE_TTL_SECONDS,
      interval: PORTAL_DEVICE_POLL_INTERVAL_SECONDS,
    });
  } catch {
    portalJson(res, 500, { error: "could_not_create_device_code" });
  }
}
