import {
  findPortalApiKeyByHash,
  touchPortalApiKey,
  type PortalApiKeyRow,
} from "./store.js";
import { hashPortalKey, isPortalKey } from "./core.js";

export function portalBearer(req: {
  headers?: Record<string, string | string[] | undefined>;
}): string {
  const header = String(req.headers?.authorization ?? "");
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  return header.slice(7).trim();
}

export async function authenticatePortalKey(req: {
  headers?: Record<string, string | string[] | undefined>;
}): Promise<PortalApiKeyRow | null> {
  const token = portalBearer(req);
  if (!isPortalKey(token)) return null;
  const key = await findPortalApiKeyByHash(hashPortalKey(token));
  if (!key) return null;
  void touchPortalApiKey(key.id).catch(() => undefined);
  return key;
}
