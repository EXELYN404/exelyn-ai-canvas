/**
 * Vercel-hosted Telegram webhook.
 *
 * Reuses the Worker bridge so both deployments share one implementation. The
 * request URL is deliberately the control-plane origin: the bridge derives the
 * agent-server base URL from it, so the function calls the Worker rather than
 * this Vercel deployment.
 *
 * `?setup=<id>` selects a per-user bot stored in Supabase. Without it, the
 * function keeps using the global TELEGRAM_* environment variables.
 */

import { handleTelegram } from "../../cloudflare-worker/telegram.js";
import { isServerSupabaseConfigured } from "../../lib/supabase/server.js";
import { getTelegramSetupById } from "../../lib/telegram/store.js";

export const config = { maxDuration: 60 };

function json(res: any, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  return "";
}

function queryValue(req: any, key: string): string {
  const direct = req.query?.[key];
  if (typeof direct === "string") return direct;
  if (Array.isArray(direct)) return String(direct[0] ?? "");
  try {
    return (
      new URL(String(req.url ?? ""), "https://localhost").searchParams.get(
        key,
      ) ?? ""
    );
  } catch {
    return "";
  }
}

async function forwardToBridge(
  req: any,
  res: any,
  env: Record<string, string>,
): Promise<void> {
  const backendUrl = envValue("EXELYN_BACKEND_URL", "VITE_BACKEND_BASE_URL");
  if (!backendUrl) {
    json(res, 503, { ok: false, error: "backend URL is not configured" });
    return;
  }
  if (!env.CONTROL_API_KEY) {
    json(res, 503, { ok: false, error: "control key is not configured" });
    return;
  }

  const body =
    typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  const request = new Request(
    `${backendUrl.replace(/\/+$/, "")}/api/telegram/webhook`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": String(
          req.headers["x-telegram-bot-api-secret-token"] || "",
        ),
      },
      body,
    },
  );

  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
  };

  const bridgeEnv = {
    ...env,
    LLM_PROXY_BASE_URL: envValue("LLM_PROXY_BASE_URL"),
    LLM_PROXY_KEY: envValue("LLM_PROXY_KEY"),
    LLM_MODEL: envValue("LLM_MODEL"),
    TELEGRAM_CHAT_MODEL: envValue("TELEGRAM_CHAT_MODEL"),
    TELEGRAM_CHAT_TIMEOUT_MS: envValue("TELEGRAM_CHAT_TIMEOUT_MS") || "12000",
    TELEGRAM_CHAT_MAX_TOKENS: envValue("TELEGRAM_CHAT_MAX_TOKENS") || "800",
  };
  const response = await handleTelegram(request, bridgeEnv, ctx);
  await Promise.allSettled(pending);

  const text = await response.text();
  res.statusCode = response.status;
  res.setHeader(
    "Content-Type",
    response.headers.get("content-type") || "application/json",
  );
  res.end(text);
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    json(res, 405, { ok: false, error: "Method not allowed" });
    return;
  }

  const setupId = queryValue(req, "setup").trim();
  if (setupId) {
    if (!isServerSupabaseConfigured()) {
      json(res, 503, { ok: false, error: "storage is not configured" });
      return;
    }
    const row = await getTelegramSetupById(setupId);
    if (!row) {
      json(res, 404, { ok: false, error: "unknown setup" });
      return;
    }
    await forwardToBridge(req, res, {
      TELEGRAM_BOT_TOKEN: row.bot_token,
      TELEGRAM_WEBHOOK_SECRET: row.webhook_secret,
      TELEGRAM_ALLOWED_CHAT_IDS: row.allowed_chat_ids,
      TELEGRAM_WORKING_DIR: row.working_dir,
      TELEGRAM_AGENT_PROFILE: row.agent_profile,
      TELEGRAM_TURN_TIMEOUT_MS: envValue("TELEGRAM_TURN_TIMEOUT_MS") || "20000",
      CONTROL_API_KEY: envValue(
        "EXELYN_SESSION_API_KEY",
        "CONTROL_API_KEY",
        "VITE_SESSION_API_KEY",
      ),
    });
    return;
  }

  const botToken = envValue("TELEGRAM_BOT_TOKEN");
  const webhookSecret = envValue("TELEGRAM_WEBHOOK_SECRET");
  if (!botToken || !webhookSecret) {
    json(res, 503, { ok: false, error: "telegram is not configured" });
    return;
  }

  await forwardToBridge(req, res, {
    TELEGRAM_BOT_TOKEN: botToken,
    TELEGRAM_WEBHOOK_SECRET: webhookSecret,
    TELEGRAM_ALLOWED_CHAT_IDS: envValue("TELEGRAM_ALLOWED_CHAT_IDS"),
    TELEGRAM_WORKING_DIR:
      envValue("TELEGRAM_WORKING_DIR") || "/workspace/project",
    TELEGRAM_AGENT_PROFILE: envValue("TELEGRAM_AGENT_PROFILE") || "default",
    TELEGRAM_TURN_TIMEOUT_MS: envValue("TELEGRAM_TURN_TIMEOUT_MS") || "20000",
    CONTROL_API_KEY: envValue(
      "EXELYN_SESSION_API_KEY",
      "CONTROL_API_KEY",
      "VITE_SESSION_API_KEY",
    ),
  });
}
