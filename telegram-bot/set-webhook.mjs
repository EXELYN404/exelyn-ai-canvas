#!/usr/bin/env node
/**
 * Register (or remove) the Telegram webhook on the EXELYN control plane.
 *
 *   node telegram-bot/set-webhook.mjs https://exelyn-control.exelynbooks.workers.dev
 *   node telegram-bot/set-webhook.mjs --delete
 *
 * Reads TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET from the environment or
 * telegram-bot/.env.
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

async function loadEnvFile(path) {
  try {
    const text = await readFile(path, "utf8");
    for (const rawLine of text.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const index = line.indexOf("=");
      const key = line.slice(0, index).trim();
      let value = line.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    /* optional */
  }
}

await loadEnvFile(join(HERE, ".env"));
await loadEnvFile(join(HERE, "..", ".env"));

const token = process.env.TELEGRAM_BOT_TOKEN || "";
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN wajib diisi.");
  process.exit(1);
}

async function call(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!data || !data.ok) {
    throw new Error((data && data.description) || `HTTP ${response.status}`);
  }
  return data.result;
}

const arg = process.argv[2] || "";
if (!arg) {
  console.error(
    "Pemakaian: node telegram-bot/set-webhook.mjs <origin> | --delete",
  );
  process.exit(1);
}

try {
  if (arg === "--delete") {
    await call("setWebhook", { url: "" });
    console.log("Webhook dihapus.");
  } else {
    const origin = arg.replace(/\/+$/, "");
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || "";
    if (!secret) {
      console.error(
        "TELEGRAM_WEBHOOK_SECRET wajib diisi agar webhook bisa diverifikasi.",
      );
      process.exit(1);
    }
    const url = `${origin}/api/telegram/webhook`;
    await call("setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
    console.log(`Webhook dipasang: ${url}`);
  }
  const info = await call("getWebhookInfo", {});
  console.log(JSON.stringify(info, null, 2));
} catch (error) {
  console.error("Gagal:", error.message);
  process.exit(1);
}
