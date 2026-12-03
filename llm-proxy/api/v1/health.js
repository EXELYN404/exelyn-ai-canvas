export const config = { maxDuration: 60 };

import {
  COARENA_KEYS,
  EXTRA_PROVIDERS,
  PROXY_KEY,
  applyCors,
  authorized,
  buildAttempts,
  fallbackModels,
  models,
  providerHeaders,
  providerSummary,
  publicId,
  requestBodyFor,
  sendJson,
  upstreamModel,
} from "./_shared.js";

async function probe(attempt) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${attempt.base}/chat/completions`, {
      method: "POST",
      headers: providerHeaders(attempt),
      body: JSON.stringify(
        requestBodyFor(attempt, {
          model: attempt.model,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 1,
          stream: false,
        }),
      ),
      signal: controller.signal,
    });
    const contentType = response.headers.get("content-type") || "";
    const ok =
      response.ok &&
      (contentType.includes("application/json") ||
        contentType.includes("text/event-stream"));
    const result = {
      provider: attempt.provider,
      model: attempt.model,
      status: response.status,
      content_type: contentType,
      ok,
      ms: Date.now() - started,
    };
    if (!ok) {
      result.detail = (await response.text()).slice(0, 200);
    }
    return result;
  } catch (error) {
    return {
      provider: attempt.provider,
      model: attempt.model,
      status: 0,
      ok: false,
      ms: Date.now() - started,
      detail: String(error?.message || error),
    };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    applyCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (String(req.query?.check || "") === "1") {
    if (!authorized(req)) {
      sendJson(res, { error: { message: "unauthorized" } }, 401);
      return;
    }
    const results = await Promise.all(
      buildAttempts(publicId).map((attempt) => probe(attempt)),
    );
    sendJson(res, {
      ok: true,
      checked_at: new Date().toISOString(),
      results,
    });
    return;
  }
  sendJson(res, {
    ok: true,
    configured: Boolean(
      PROXY_KEY && (COARENA_KEYS.length || EXTRA_PROVIDERS.length),
    ),
    keys: COARENA_KEYS.length,
    providers: providerSummary(),
    models,
    fallbackModels,
    upstream: Object.fromEntries(models.map((id) => [id, upstreamModel(id)])),
  });
}
