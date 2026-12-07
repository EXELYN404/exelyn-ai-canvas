export const TELEGRAM_BOT_TOKEN_PATTERN = /^\d{6,}:[A-Za-z0-9_-]{30,}$/;
const CHAT_ID_PATTERN = /^-?\d{1,20}$/;

export function isTelegramBotToken(value: string): boolean {
  return TELEGRAM_BOT_TOKEN_PATTERN.test(value.trim());
}

export function maskTelegramToken(token: string): string {
  const [botId, secret] = token.split(":");
  if (!secret) return `${token.slice(0, 4)}…`;
  return `${botId}:${secret.slice(0, 4)}…${secret.slice(-4)}`;
}

export interface NormalizedChatIds {
  value: string;
  invalid: string[];
}

/**
 * Telegram chat ids are integers, negative for groups. Accept comma, space,
 * semicolon or newline separated input, dedupe, and cap the list.
 */
export function normalizeChatIds(input: unknown): NormalizedChatIds {
  const raw = Array.isArray(input) ? input.join(",") : String(input ?? "");
  const parts = raw
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const invalid = parts.filter((part) => !CHAT_ID_PATTERN.test(part));
  const valid = parts.filter((part) => CHAT_ID_PATTERN.test(part));
  return {
    value: Array.from(new Set(valid)).slice(0, 20).join(","),
    invalid,
  };
}

export function telegramWebhookUrl(origin: string, setupId: string): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/api/telegram/webhook?setup=${encodeURIComponent(setupId)}`;
}

/** Public origin Telegram can reach. Prefer the configured production alias. */
export function telegramPublicOrigin(req: {
  headers?: Record<string, string | string[] | undefined>;
}): string {
  const configured = process.env.TELEGRAM_PUBLIC_ORIGIN;
  if (configured) return configured.replace(/\/+$/, "");

  const host = String(req.headers?.host ?? "localhost");
  const forwarded = String(req.headers?.["x-forwarded-proto"] ?? "https");
  const protocol = forwarded.split(",")[0].trim() || "https";
  return `${protocol}://${host}`.replace(/\/+$/, "");
}
