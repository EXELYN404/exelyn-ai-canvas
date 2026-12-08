import {
  isServerSupabaseConfigured,
  requireUser,
} from "../../lib/supabase/server.js";
import {
  applyPortalCors,
  currentPeriod,
  portalJson,
  portalMonthlyLimit,
  portalQuery,
  readPortalBody,
} from "../../lib/portal/http.js";
import {
  createPortalApiKey,
  getPortalUsage,
  listPortalApiKeys,
  revokePortalApiKey,
  type PortalApiKeyRow,
} from "../../lib/portal/store.js";

export const config = { maxDuration: 30 };

function publicKey(row: PortalApiKeyRow) {
  return {
    id: row.id,
    name: row.name,
    key_prefix: row.key_prefix,
    last_used_at: row.last_used_at,
    created_at: row.created_at,
    is_active: row.is_active,
  };
}

async function usageFor(userId: string) {
  const limit = portalMonthlyLimit();
  const period = currentPeriod();
  let requestCount = 0;
  try {
    requestCount = await getPortalUsage(userId, period);
  } catch {
    requestCount = 0;
  }
  return { period, request_count: requestCount, limit };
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

  const user = await requireUser(req);
  if (!user) {
    portalJson(res, 401, { error: "not_signed_in" });
    return;
  }

  if (req.method === "GET") {
    const [keys, usage] = await Promise.all([
      listPortalApiKeys(user.id),
      usageFor(user.id),
    ]);
    portalJson(res, 200, {
      keys: keys.filter((row) => row.is_active).map(publicKey),
      usage,
    });
    return;
  }

  if (req.method === "POST") {
    const body = readPortalBody(req);
    const name =
      String(body.name ?? "EXELYN Portal")
        .trim()
        .slice(0, 80) || "EXELYN Portal";
    try {
      const created = await createPortalApiKey(user.id, name);
      portalJson(res, 200, {
        key: created.key,
        record: publicKey(created.row),
        usage: await usageFor(user.id),
      });
    } catch (error) {
      const limited =
        error instanceof Error && error.message === "key_limit_reached";
      portalJson(res, limited ? 400 : 500, {
        error: limited ? "key_limit_reached" : "could_not_create_key",
      });
    }
    return;
  }

  if (req.method === "DELETE") {
    const id = portalQuery(req, "id").trim();
    if (!id) {
      portalJson(res, 400, { error: "missing_id" });
      return;
    }
    const revoked = await revokePortalApiKey(user.id, id);
    if (!revoked) {
      portalJson(res, 404, { error: "not_found" });
      return;
    }
    portalJson(res, 200, { ok: true, record: publicKey(revoked) });
    return;
  }

  portalJson(res, 405, { error: "method_not_allowed" });
}
