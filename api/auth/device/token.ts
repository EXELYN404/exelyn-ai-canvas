import { isServerSupabaseConfigured } from "../../../lib/supabase/server.js";
import { requestOrigin } from "../../../lib/portal/core.js";
import {
  applyPortalCors,
  portalJson,
  readPortalBody,
} from "../../../lib/portal/http.js";
import {
  consumeDeviceAuthKey,
  findDeviceAuthCodeByDeviceCode,
  markDeviceAuthCode,
} from "../../../lib/portal/store.js";

export const config = { maxDuration: 15 };

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    applyPortalCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    portalJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  if (!isServerSupabaseConfigured()) {
    portalJson(res, 503, { error: "Portal storage is not configured" });
    return;
  }

  const body = readPortalBody(req);
  const deviceCode = String(body.deviceCode ?? body.device_code ?? "").trim();
  if (!deviceCode) {
    portalJson(res, 400, { error: "invalid_grant" });
    return;
  }

  const row = await findDeviceAuthCodeByDeviceCode(deviceCode);
  if (!row) {
    portalJson(res, 400, { error: "invalid_grant" });
    return;
  }
  if (Date.parse(row.expires_at) <= Date.now() && row.status !== "approved") {
    await markDeviceAuthCode(row.id, { status: "expired" }).catch(
      () => undefined,
    );
    portalJson(res, 400, { error: "expired_token" });
    return;
  }
  if (row.status === "pending") {
    portalJson(res, 400, { error: "authorization_pending" });
    return;
  }
  if (row.status === "denied") {
    portalJson(res, 400, { error: "access_denied" });
    return;
  }
  if (row.status !== "approved" || !row.generated_api_key) {
    portalJson(res, 400, { error: "expired_token" });
    return;
  }

  const consumed = await consumeDeviceAuthKey(row.id, row.generated_api_key);
  if (!consumed) {
    portalJson(res, 400, { error: "expired_token" });
    return;
  }

  portalJson(res, 200, {
    access_token: row.generated_api_key,
    token_type: "Bearer",
    base_url: `${requestOrigin(req)}/api/v1`,
    scope: "models chat.completions",
  });
}
