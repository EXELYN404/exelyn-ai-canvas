export const config = { maxDuration: 60 };

import {
  applyCors,
  authorized,
  buildAttempts,
  isRetryableStatus,
  publicId,
  readJson,
  relayUpstream,
  requestBodyFor,
  retryAfterMs,
  sendJson,
  sleep,
  upstreamModel,
  providerHeaders,
} from "../_shared.js";

const MAX_TOTAL_WAIT_MS = 45_000;
const SAFETY_WAIT_MS = 250;
const MAX_CONCURRENCY = Math.max(
  1,
  Number(process.env.LLM_CONCURRENCY || process.env.COARENA_CONCURRENCY) || 4,
);

let active = 0;
const waiters = [];
const cooldowns = new Map();

async function acquireSlot() {
  if (active < MAX_CONCURRENCY) {
    active += 1;
    return;
  }
  await new Promise((resolve) => waiters.push(resolve));
  active += 1;
}

function releaseSlot() {
  active -= 1;
  const next = waiters.shift();
  if (next) next();
}

function cooldownKey(attempt) {
  return `${attempt.provider}:${attempt.model}`;
}

function cool(attempt, status) {
  const seconds = status === 401 || status === 403 ? 600 : 120;
  cooldowns.set(cooldownKey(attempt), Date.now() + seconds * 1000);
}

function warm(attempt) {
  cooldowns.delete(cooldownKey(attempt));
}

function attemptPlan(payload) {
  const attempts = buildAttempts(payload.model);
  const now = Date.now();
  // A provider in cooldown cannot recover within this request, so skip it and
  // let the next route answer. Only fall back to the full list when every
  // provider is cooling (for example a single-key deployment).
  const fresh = attempts.filter(
    (attempt) => (cooldowns.get(cooldownKey(attempt)) || 0) <= now,
  );
  return fresh.length ? fresh : attempts;
}

async function call(attempt, payload) {
  await acquireSlot();
  try {
    return await fetch(`${attempt.base}/chat/completions`, {
      method: "POST",
      headers: providerHeaders(attempt),
      body: JSON.stringify(requestBodyFor(attempt, payload)),
    });
  } finally {
    releaseSlot();
  }
}

function responseHeaders(attempt, attempts, fallback) {
  return {
    "x-exelyn-provider": attempt.provider,
    "x-exelyn-model": attempt.model,
    "x-exelyn-attempts": String(attempts),
    ...(fallback ? { "x-exelyn-fallback": fallback } : {}),
  };
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    applyCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!authorized(req)) {
    sendJson(res, { error: { message: "unauthorized" } }, 401);
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, { error: { message: "method not allowed" } }, 405);
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch {
    sendJson(res, { error: { message: "invalid json" } }, 400);
    return;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    sendJson(res, { error: { message: "body must be a JSON object" } }, 400);
    return;
  }

  const primaryModel = upstreamModel(payload.model || publicId);
  const plan = attemptPlan(payload);
  if (!plan.length) {
    sendJson(
      res,
      { error: { message: "no LLM provider is configured" } },
      503,
    );
    return;
  }

  let primaryResponse = null;
  let primaryAttempt = null;
  let lastResponse = null;
  let lastAttempt = null;
  let attempts = 0;
  let totalWait = 0;

  for (const attempt of plan) {
    // The requested Coarena model is the primary route regardless of which
    // account carries it; everything else is a fallback.
    const primaryRoute = attempt.coarena && attempt.model === primaryModel;
    let response;
    try {
      response = await call(attempt, payload);
    } catch {
      continue;
    }
    attempts += 1;

    const contentType = response.headers.get("content-type") || "";
    const usableBody =
      contentType.includes("application/json") ||
      contentType.includes("text/event-stream");
    if (response.ok && !usableBody) {
      // Some gateways answer a healthy-looking 200 with a plain-text
      // placeholder. Never pass that to the agent as a completion.
      response = new Response(
        `invalid content-type from ${attempt.provider}: ${contentType || "none"}`,
        { status: 502, headers: { "content-type": "text/plain" } },
      );
      cool(attempt, 502);
    }

    if (primaryRoute && !primaryResponse) {
      primaryResponse = response;
      primaryAttempt = attempt;
    }
    lastResponse = response;
    lastAttempt = attempt;

    // Any rejection from a fallback means "this route is unusable" (bad key,
    // missing model, unsupported payload). Keep walking the chain instead of
    // surfacing a provider-specific error the agent cannot recover from.
    const retryable =
      isRetryableStatus(response.status) ||
      (!primaryRoute && response.status >= 400);

    if (!retryable) {
      if (response.status === 401 || response.status === 403) {
        cool(attempt, response.status);
      } else {
        warm(attempt);
      }
      const fallback =
        attempt.provider !== "coarena" || attempt.model !== primaryModel;
      relayUpstream(
        res,
        response,
        responseHeaders(
          attempt,
          attempts,
          fallback ? `${attempt.provider}:${attempt.model}` : null,
        ),
      );
      return;
    }

    cool(attempt, response.status);
  }

  // Every provider failed. Wait for the primary's retry-after and retry it
  // once so a short Coarena window recovers without the agent seeing a 429.
  const waitSource = primaryResponse || lastResponse;
  if (waitSource && isRetryableStatus(waitSource.status)) {
    const wait = retryAfterMs(waitSource) ?? 1_000;
    const retryTarget =
      plan.find(
        (attempt) => attempt.coarena && attempt.model === primaryModel,
      ) || plan[0];
    if (totalWait + wait <= MAX_TOTAL_WAIT_MS) {
      totalWait += wait;
      await sleep(wait + SAFETY_WAIT_MS);
      try {
        const retry = await call(retryTarget, payload);
        attempts += 1;
        if (!isRetryableStatus(retry.status)) {
          relayUpstream(
            res,
            retry,
            responseHeaders(
              retryTarget,
              attempts,
              `${retryTarget.provider}:${retryTarget.model}`,
            ),
          );
          return;
        }
        primaryResponse = retry;
        primaryAttempt = retryTarget;
      } catch {
        // Keep the last response from the first pass.
      }
    }
  }

  // Prefer the primary route's response: a Coarena 429 makes the agent retry,
  // while a fallback 401/404 would end the session for good.
  const finalResponse = primaryResponse || lastResponse;
  const finalAttempt = primaryResponse ? primaryAttempt : lastAttempt;
  if (finalResponse) {
    const headers = responseHeaders(
      finalAttempt || plan[0],
      attempts,
      finalAttempt ? `${finalAttempt.provider}:${finalAttempt.model}` : null,
    );
    if (lastResponse && lastResponse !== finalResponse && lastAttempt) {
      headers["x-exelyn-last-provider"] =
        `${lastAttempt.provider}:${lastAttempt.model}`;
      headers["x-exelyn-last-status"] = String(lastResponse.status);
    }
    relayUpstream(res, finalResponse, headers);
    return;
  }

  sendJson(
    res,
    { error: { message: "all LLM providers are unreachable" } },
    502,
  );
}
