import { randomBytes } from "node:crypto";
import {
  isServerSupabaseConfigured,
  requireUser,
} from "../../lib/supabase/server.js";
import {
  getTelegramSetupByUser,
  saveTelegramSetup,
  updateTelegramAllowlist,
  deleteTelegramSetup,
  type TelegramSetupRow,
} from "../../lib/telegram/store.js";
import {
  combineChatIds,
  maskTelegramToken,
  normalizeChatIds,
  removeChatIds,
  telegramPublicOrigin,
  telegramWebhookUrl,
} from "../../lib/telegram/core.js";
import {
  deleteTelegramWebhook,
  getTelegramMe,
  getTelegramWebhookInfo,
  setTelegramWebhook,
} from "../../lib/telegram/server.js";

export const config = { maxDuration: 30 };

function setCors(res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,POST,PATCH,DELETE,OPTIONS",
  );
  res.setHeader("Access-Control-Allow-Headers", "authorization,content-type");
}

function json(res: any, status: number, body: unknown) {
  setCors(res);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function readBody(req: any): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return req.body as Record<string, unknown>;
}

function setupState(
  row: TelegramSetupRow,
  origin: string,
  webhook: Awaited<ReturnType<typeof getTelegramWebhookInfo>> | null,
) {
  return {
    connected: true,
    setupId: row.setup_id,
    botUsername: row.bot_username ?? "",
    webhookUrl: telegramWebhookUrl(origin, row.setup_id),
    allowedChatIds: row.allowed_chat_ids,
    tokenHint: maskTelegramToken(row.bot_token),
    webhook: webhook
      ? {
          url: webhook.url ?? "",
          pendingUpdateCount: webhook.pending_update_count ?? 0,
          lastErrorDate: webhook.last_error_date ?? null,
          lastErrorMessage: webhook.last_error_message ?? null,
        }
      : null,
  };
}

async function loadWebhookInfo(row: TelegramSetupRow) {
  try {
    return await getTelegramWebhookInfo(row.bot_token);
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!isServerSupabaseConfigured()) {
    json(res, 503, {
      error: "Penyimpanan Telegram di server belum dikonfigurasi.",
    });
    return;
  }

  const user = await requireUser(req);
  if (!user) {
    json(res, 401, { error: "Masuk dulu untuk menghubungkan Telegram." });
    return;
  }

  const origin = telegramPublicOrigin(req);

  if (req.method === "GET") {
    const row = await getTelegramSetupByUser(user.id);
    if (!row) {
      json(res, 200, { connected: false });
      return;
    }
    json(res, 200, setupState(row, origin, await loadWebhookInfo(row)));
    return;
  }

  if (req.method === "DELETE") {
    const row = await getTelegramSetupByUser(user.id);
    if (row) {
      await deleteTelegramWebhook(row.bot_token).catch(() => undefined);
      await deleteTelegramSetup(user.id);
    }
    json(res, 200, { connected: false });
    return;
  }

  if (req.method === "PATCH") {
    const body = readBody(req);
    const replace =
      body.allowedChatIds !== undefined
        ? normalizeChatIds(body.allowedChatIds)
        : null;
    const add =
      body.addChatIds !== undefined ? normalizeChatIds(body.addChatIds) : null;
    const remove =
      body.removeChatIds !== undefined
        ? normalizeChatIds(body.removeChatIds)
        : null;
    const invalid = [
      ...(replace?.invalid ?? []),
      ...(add?.invalid ?? []),
      ...(remove?.invalid ?? []),
    ];
    if (invalid.length > 0) {
      json(res, 400, {
        error: `Chat ID tidak valid: ${invalid.join(", ")}`,
      });
      return;
    }

    const existing = await getTelegramSetupByUser(user.id);
    if (!existing) {
      json(res, 404, { error: "Telegram belum terhubung." });
      return;
    }

    let next = existing.allowed_chat_ids;
    if (replace) next = replace.value;
    if (add) next = combineChatIds(next, add.value);
    if (remove) next = removeChatIds(next, remove.value);

    const row = await updateTelegramAllowlist(user.id, next);
    if (!row) {
      json(res, 404, { error: "Telegram belum terhubung." });
      return;
    }
    json(res, 200, setupState(row, origin, await loadWebhookInfo(row)));
    return;
  }

  if (req.method !== "POST") {
    json(res, 405, { error: "Method not allowed" });
    return;
  }

  const body = readBody(req);
  const botToken = String(body.botToken ?? "").trim();
  const allowlist = normalizeChatIds(body.allowedChatIds);
  if (allowlist.invalid.length > 0) {
    json(res, 400, {
      error: `Chat ID tidak valid: ${allowlist.invalid.join(", ")}`,
    });
    return;
  }

  let bot;
  try {
    bot = await getTelegramMe(botToken);
  } catch (error) {
    json(res, 400, {
      error: `Token bot ditolak Telegram: ${
        error instanceof Error ? error.message : "token tidak valid"
      }`,
    });
    return;
  }

  const existing = await getTelegramSetupByUser(user.id);
  const setupId = existing?.setup_id ?? randomBytes(18).toString("base64url");
  const webhookSecret = randomBytes(32).toString("hex");
  const webhookUrl = telegramWebhookUrl(origin, setupId);

  try {
    await setTelegramWebhook(botToken, webhookUrl, webhookSecret);
  } catch (error) {
    json(res, 502, {
      error: `Gagal memasang webhook: ${
        error instanceof Error ? error.message : "Telegram error"
      }`,
    });
    return;
  }

  if (existing && existing.bot_token !== botToken) {
    await deleteTelegramWebhook(existing.bot_token).catch(() => undefined);
  }

  const row = await saveTelegramSetup({
    user_id: user.id,
    setup_id: setupId,
    bot_id: bot.id,
    bot_username: bot.username ?? "",
    bot_token: botToken,
    webhook_secret: webhookSecret,
    // Reconnecting a token must not silently drop an existing allowlist.
    allowed_chat_ids: existing
      ? combineChatIds(existing.allowed_chat_ids, allowlist.value)
      : allowlist.value,
    working_dir:
      existing?.working_dir ??
      process.env.TELEGRAM_WORKING_DIR ??
      "/workspace/project",
    agent_profile:
      existing?.agent_profile ??
      process.env.TELEGRAM_AGENT_PROFILE ??
      "default",
  });

  if (!row) {
    await deleteTelegramWebhook(botToken).catch(() => undefined);
    json(res, 500, { error: "Gagal menyimpan konfigurasi Telegram." });
    return;
  }

  json(res, 200, setupState(row, origin, await loadWebhookInfo(row)));
}
