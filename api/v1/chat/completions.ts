import { Readable } from "node:stream";
import { isServerSupabaseConfigured } from "../../../lib/supabase/server.js";
import { authenticatePortalKey } from "../../../lib/portal/auth.js";
import {
  portalLlmBaseUrl,
  portalLlmConfigured,
  portalLlmKey,
} from "../../../lib/portal/llm.js";
import {
  applyPortalCors,
  openAiError,
  portalJson,
  portalMonthlyLimit,
  readPortalBody,
} from "../../../lib/portal/http.js";
import { consumePortalQuota } from "../../../lib/portal/store.js";

export const config = { maxDuration: 60 };

const UPSTREAM_TIMEOUT_MS = 55_000;

function copyHeader(res: any, upstream: Response, name: string): void {
  const value = upstream.headers.get(name);
  if (value) res.setHeader(name, value);
}

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    applyPortalCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    openAiError(res, 405, "Method not allowed");
    return;
  }
  if (!isServerSupabaseConfigured()) {
    openAiError(res, 503, "Portal storage is not configured", "server_error");
    return;
  }

  const apiKey = await authenticatePortalKey(req);
  if (!apiKey) {
    openAiError(
      res,
      401,
      "Invalid or revoked API key",
      "authentication_error",
      "invalid_api_key",
    );
    return;
  }

  const body = readPortalBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    openAiError(res, 400, "Body must be a JSON object");
    return;
  }

  if (!portalLlmConfigured()) {
    openAiError(res, 503, "LLM proxy is not configured", "server_error");
    return;
  }

  const limit = portalMonthlyLimit();
  let quota: { allowed: boolean; used: number; period: string };
  try {
    quota = await consumePortalQuota(apiKey.user_id, limit);
  } catch {
    openAiError(res, 503, "Could not check the account quota", "server_error");
    return;
  }
  if (!quota.allowed) {
    res.setHeader("x-exelyn-quota-used", String(quota.used));
    res.setHeader("x-exelyn-quota-limit", String(limit));
    openAiError(
      res,
      429,
      `Monthly request quota reached (${quota.used}/${limit}).`,
      "insufficient_quota",
      "quota_exceeded",
    );
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const abort = () => controller.abort();
  res.on?.("close", () => {
    if (!res.writableEnded) abort();
  });

  try {
    const upstream = await fetch(`${portalLlmBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${portalLlmKey()}`,
        "Content-Type": "application/json",
        "Accept-Encoding": "identity",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (upstream.status === 401 || upstream.status === 403) {
      openAiError(
        res,
        502,
        "The EXELYN LLM gateway rejected its upstream credentials",
        "server_error",
      );
      return;
    }

    res.statusCode = upstream.status;
    copyHeader(res, upstream, "content-type");
    copyHeader(res, upstream, "cache-control");
    copyHeader(res, upstream, "retry-after");
    copyHeader(res, upstream, "retry-after-ms");
    copyHeader(res, upstream, "x-exelyn-provider");
    copyHeader(res, upstream, "x-exelyn-model");
    copyHeader(res, upstream, "x-exelyn-fallback");
    res.setHeader("x-exelyn-quota-used", String(quota.used));
    res.setHeader("x-exelyn-quota-limit", String(limit));
    applyPortalCors(res);
    if (
      (upstream.headers.get("content-type") || "").includes("text/event-stream")
    ) {
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
    }
    res.flushHeaders?.();

    if (!upstream.body) {
      res.end();
      return;
    }
    Readable.fromWeb(upstream.body as any).pipe(res);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (res.headersSent) {
      res.end();
    } else {
      portalJson(res, 504, {
        error: {
          message: `EXELYN LLM timeout: ${message.slice(0, 160)}`,
          type: "server_error",
        },
      });
    }
  } finally {
    clearTimeout(timer);
  }
}
