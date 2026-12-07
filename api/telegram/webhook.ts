/**
 * Vercel-hosted Telegram webhook.
 *
 * Reuses the Worker bridge so both deployments share one implementation. The
 * request URL is deliberately the control-plane origin: the bridge derives the
 * agent-server base URL from it, so the function calls the Worker rather than
 * this Vercel deployment.
 */

import { handleTelegram } from "../../cloudflare-worker/telegram.js";

export const config = { maxDuration: 60 };

function envValue(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  return "";
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
    return;
  }

  const botToken = envValue("TELEGRAM_BOT_TOKEN");
  const webhookSecret = envValue("TELEGRAM_WEBHOOK_SECRET");
  const backendUrl = envValue("EXELYN_BACKEND_URL", "VITE_BACKEND_BASE_URL");
  const controlKey = envValue(
    "EXELYN_SESSION_API_KEY",
    "CONTROL_API_KEY",
    "VITE_SESSION_API_KEY",
  );

  if (!botToken || !webhookSecret || !backendUrl) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, error: "telegram is not configured" }));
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
  const env = {
    TELEGRAM_BOT_TOKEN: botToken,
    TELEGRAM_WEBHOOK_SECRET: webhookSecret,
    TELEGRAM_ALLOWED_CHAT_IDS: envValue("TELEGRAM_ALLOWED_CHAT_IDS"),
    TELEGRAM_WORKING_DIR: envValue("TELEGRAM_WORKING_DIR") || "/workspace/project",
    TELEGRAM_AGENT_PROFILE: envValue("TELEGRAM_AGENT_PROFILE") || "default",
    TELEGRAM_TURN_TIMEOUT_MS: envValue("TELEGRAM_TURN_TIMEOUT_MS") || "20000",
    CONTROL_API_KEY: controlKey,
  };

  const response = await handleTelegram(request, env, ctx);
  await Promise.allSettled(pending);

  const text = await response.text();
  res.statusCode = response.status;
  res.setHeader(
    "Content-Type",
    response.headers.get("content-type") || "application/json",
  );
  res.end(text);
}
