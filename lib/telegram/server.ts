import { isTelegramBotToken } from "./core.js";

export interface TelegramBotInfo {
  id: number;
  username?: string;
  first_name?: string;
}

export interface TelegramWebhookInfo {
  url?: string;
  pending_update_count?: number;
  last_error_date?: number;
  last_error_message?: string;
}

async function telegramCall<T>(
  token: string,
  method: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch(
    `https://api.telegram.org/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    ok?: boolean;
    result?: T;
    description?: string;
  } | null;
  if (!data?.ok) {
    throw new Error(data?.description || `Telegram HTTP ${response.status}`);
  }
  return data.result as T;
}

export async function getTelegramMe(token: string): Promise<TelegramBotInfo> {
  if (!isTelegramBotToken(token)) {
    throw new Error("Format token bot tidak valid.");
  }
  return telegramCall<TelegramBotInfo>(token, "getMe");
}

export async function setTelegramWebhook(
  token: string,
  url: string,
  secret: string,
): Promise<void> {
  await telegramCall(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  });
}

export async function deleteTelegramWebhook(token: string): Promise<void> {
  await telegramCall(token, "deleteWebhook", {
    drop_pending_updates: false,
  });
}

export async function getTelegramWebhookInfo(
  token: string,
): Promise<TelegramWebhookInfo> {
  return telegramCall<TelegramWebhookInfo>(token, "getWebhookInfo");
}
