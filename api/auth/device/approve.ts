import {
  isServerSupabaseConfigured,
  requireUser,
} from "../../../lib/supabase/server.js";
import { normalizeUserCode } from "../../../lib/portal/core.js";
import {
  applyPortalCors,
  portalJson,
  readPortalBody,
} from "../../../lib/portal/http.js";
import {
  createPortalApiKey,
  findDeviceAuthCodeByUserCode,
  markDeviceAuthCode,
  revokePortalApiKey,
} from "../../../lib/portal/store.js";

export const config = { maxDuration: 30 };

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

  const user = await requireUser(req);
  if (!user) {
    portalJson(res, 401, { error: "not_signed_in" });
    return;
  }

  const body = readPortalBody(req);
  const userCode = normalizeUserCode(body.userCode ?? body.user_code);
  if (!userCode) {
    portalJson(res, 400, { error: "invalid_user_code" });
    return;
  }

  const row = await findDeviceAuthCodeByUserCode(userCode);
  if (!row) {
    portalJson(res, 404, { error: "not_found" });
    return;
  }
  if (Date.parse(row.expires_at) <= Date.now()) {
    await markDeviceAuthCode(row.id, { status: "expired" }).catch(
      () => undefined,
    );
    portalJson(res, 410, { error: "expired_token" });
    return;
  }
  if (row.status === "denied") {
    portalJson(res, 409, { error: "access_denied" });
    return;
  }
  if (row.status === "approved") {
    portalJson(res, 200, {
      status: "approved",
      already_approved: true,
      client_name: row.client_name,
    });
    return;
  }
  if (row.status !== "pending") {
    portalJson(res, 410, { error: "expired_token" });
    return;
  }

  const action = String(body.action ?? "approve").toLowerCase();
  if (action === "deny" || action === "denied") {
    await markDeviceAuthCode(row.id, { status: "denied" }, "pending");
    portalJson(res, 200, { status: "denied", client_name: row.client_name });
    return;
  }

  let created: Awaited<ReturnType<typeof createPortalApiKey>>;
  try {
    created = await createPortalApiKey(user.id, row.client_name);
  } catch (error) {
    const message =
      error instanceof Error && error.message === "key_limit_reached"
        ? "key_limit_reached"
        : "could_not_create_key";
    portalJson(res, message === "key_limit_reached" ? 400 : 500, {
      error: message,
    });
    return;
  }

  const approved = await markDeviceAuthCode(
    row.id,
    {
      status: "approved",
      user_id: user.id,
      generated_api_key: created.key,
      approved_at: new Date().toISOString(),
    },
    "pending",
  );
  if (!approved) {
    await revokePortalApiKey(user.id, created.row.id).catch(() => undefined);
    portalJson(res, 409, { error: "already_processed" });
    return;
  }

  portalJson(res, 200, {
    status: "approved",
    client_name: row.client_name,
    key_prefix: created.row.key_prefix,
  });
}
