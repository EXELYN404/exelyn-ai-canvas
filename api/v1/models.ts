import { isServerSupabaseConfigured } from "../../lib/supabase/server.js";
import { authenticatePortalKey } from "../../lib/portal/auth.js";
import {
  fetchPortalModels,
  portalLlmConfigured,
} from "../../lib/portal/llm.js";
import {
  applyPortalCors,
  openAiError,
  portalJson,
} from "../../lib/portal/http.js";

export const config = { maxDuration: 30 };

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    applyPortalCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "GET") {
    openAiError(res, 405, "Method not allowed");
    return;
  }
  if (!isServerSupabaseConfigured()) {
    openAiError(res, 503, "Portal storage is not configured");
    return;
  }
  const key = await authenticatePortalKey(req);
  if (!key) {
    openAiError(
      res,
      401,
      "Invalid or revoked API key",
      "authentication_error",
      "invalid_api_key",
    );
    return;
  }
  if (!portalLlmConfigured()) {
    openAiError(res, 503, "LLM proxy is not configured", "server_error");
    return;
  }
  try {
    const models = await fetchPortalModels();
    portalJson(res, 200, { object: "list", data: models });
  } catch {
    openAiError(
      res,
      502,
      "Could not load the EXELYN model catalog",
      "server_error",
    );
  }
}
