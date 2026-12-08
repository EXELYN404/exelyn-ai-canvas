import { getAccessToken } from "./supabase-auth";

export interface TelegramWebhookStatus {
  url: string;
  pendingUpdateCount: number;
  lastErrorDate: number | null;
  lastErrorMessage: string | null;
}

export interface TelegramSetupState {
  connected: boolean;
  setupId?: string;
  botUsername?: string;
  webhookUrl?: string;
  allowedChatIds?: string;
  tokenHint?: string;
  webhook?: TelegramWebhookStatus | null;
}

const API_BASE = (import.meta.env.VITE_TELEGRAM_API_BASE_URL ?? "").replace(
  /\/+$/,
  "",
);

const endpoint = `${API_BASE}/api/telegram/setup`;

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Masuk dulu untuk menghubungkan Telegram.");
  }

  const response = await fetch(endpoint, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  if (!response.ok) {
    throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  }
  return data as T;
}

export function getTelegramSetup(): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("GET");
}

export function connectTelegram(
  botToken: string,
  allowedChatIds: string,
): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("POST", { botToken, allowedChatIds });
}

export function saveTelegramAllowlist(
  allowedChatIds: string,
): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("PATCH", { allowedChatIds });
}

/** Merge new ids into the account allowlist; existing ids are kept. */
export function addTelegramChatIds(
  chatIds: string | string[],
): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("PATCH", { addChatIds: chatIds });
}

/** Remove one id without touching the rest of the integration. */
export function removeTelegramChatId(
  chatId: string,
): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("PATCH", { removeChatIds: chatId });
}

export function disconnectTelegram(): Promise<TelegramSetupState> {
  return request<TelegramSetupState>("DELETE");
}
