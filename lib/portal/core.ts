import { createHash, randomBytes } from "node:crypto";

export const PORTAL_KEY_PREFIX = "sk-exelyn-";
export const PORTAL_KEY_RANDOM_CHARS = 48;
export const PORTAL_DEVICE_TTL_SECONDS = 300;
export const PORTAL_DEVICE_POLL_INTERVAL_SECONDS = 3;
export const PORTAL_DEFAULT_MONTHLY_LIMIT = 2000;
export const PORTAL_MAX_KEYS_PER_USER = 20;

const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A fresh `sk-exelyn-` token with 48 cryptographically random hex chars. */
export function generatePortalKey(): string {
  return `${PORTAL_KEY_PREFIX}${randomBytes(24).toString("hex")}`;
}

export function hashPortalKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Safe display value for tables and logs. Never store the plaintext key. */
export function maskPortalKey(key: string): string {
  const body = key.startsWith(PORTAL_KEY_PREFIX)
    ? key.slice(PORTAL_KEY_PREFIX.length)
    : key;
  return `${PORTAL_KEY_PREFIX}${body.slice(0, 4)}••••••••${body.slice(-4)}`;
}

export function isPortalKey(value: string): boolean {
  return /^sk-exelyn-[A-Za-z0-9_-]{36,64}$/.test(value);
}

/** Short human code shown on /connect, e.g. EXLN-8492. */
export function generateUserCode(): string {
  const bytes = randomBytes(4);
  let body = "";
  for (const byte of bytes)
    body += USER_CODE_ALPHABET[byte % USER_CODE_ALPHABET.length];
  return `EXLN-${body}`;
}

export function normalizeUserCode(value: unknown): string | null {
  const compact = String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith("EXLN") ? compact.slice(4) : compact;
  return /^[A-Z0-9]{4}$/.test(body) ? `EXLN-${body}` : null;
}

export function generateDeviceCode(): string {
  return randomBytes(32).toString("base64url");
}

export function sanitizeClientName(value: unknown): string {
  const name = String(value ?? "").trim();
  return (name || "EXELYN AGENT").slice(0, 80);
}

export function parseMonthlyLimit(value: unknown): number {
  if (value === undefined || value === null || value === "") {
    return PORTAL_DEFAULT_MONTHLY_LIMIT;
  }
  const limit = Number(value);
  return Number.isFinite(limit) && limit >= 0
    ? Math.floor(limit)
    : PORTAL_DEFAULT_MONTHLY_LIMIT;
}

export function requestOrigin(req: {
  headers?: Record<string, string | string[] | undefined>;
}): string {
  const header = (name: string) => {
    const value = req.headers?.[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const proto = String(header("x-forwarded-proto") ?? "https")
    .split(",")[0]
    .trim();
  const host = String(
    header("x-forwarded-host") ??
      header("host") ??
      "exelyn-ai-cloud.vercel.app",
  )
    .split(",")[0]
    .trim();
  const safeProto = proto === "http" ? "http" : "https";
  return `${safeProto}://${host || "exelyn-ai-cloud.vercel.app"}`;
}
