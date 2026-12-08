import {
  isServerSupabaseConfigured,
  requireUser,
} from "../../lib/supabase/server.js";
import { requestOrigin } from "../../lib/portal/core.js";
import {
  applyPortalCors,
  currentPeriod,
  portalJson,
  portalMonthlyLimit,
} from "../../lib/portal/http.js";
import { fetchPortalModels } from "../../lib/portal/llm.js";
import { getPortalUsage } from "../../lib/portal/store.js";

export const config = { maxDuration: 30 };

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    applyPortalCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "GET") {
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

  let models: Awaited<ReturnType<typeof fetchPortalModels>> = [];
  let modelsError = false;
  try {
    models = await fetchPortalModels();
  } catch {
    modelsError = true;
  }

  const limit = portalMonthlyLimit();
  const period = currentPeriod();
  let requestCount = 0;
  try {
    requestCount = await getPortalUsage(user.id, period);
  } catch {
    requestCount = 0;
  }

  portalJson(res, 200, {
    base_url: `${requestOrigin(req)}/api/v1`,
    models,
    default_model: models[0]?.id ?? null,
    models_error: modelsError,
    usage: { period, request_count: requestCount, limit },
  });
}
