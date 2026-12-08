import {
  EXELYN_SUPABASE_ANON_KEY,
  EXELYN_SUPABASE_URL,
  isSupabaseConfigured,
} from "./config";
import { getAccessToken } from "./supabase-auth";
import {
  isDirectChatMessage,
  readDirectChatSessions,
  writeDirectChatSessions,
  type DirectChatSession,
} from "./direct-chat-store";

/**
 * Account copy of sandbox-free Chat sessions.
 *
 * `exelyn_conversations` already has per-user RLS. A `direct-chat` backend id
 * separates these typed transcripts from the markdown snapshots written for
 * agent conversations, so one table serves both history views without mixing
 * their shapes.
 */
export const DIRECT_CHAT_BACKEND_ID = "direct-chat";
const TABLE = "exelyn_conversations";
const REMOTE_LIMIT = 200;

const tableUrl = () => `${EXELYN_SUPABASE_URL}/rest/v1/${TABLE}`;

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken();
  if (!token) throw new Error("Not signed in");
  return {
    apikey: EXELYN_SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

interface ConversationRow {
  id: string;
  title: string;
  backend_id: string | null;
  messages: unknown[];
  created_at: string;
  updated_at: string;
}

function toSession(row: ConversationRow): DirectChatSession | null {
  if (
    typeof row.id !== "string" ||
    !Array.isArray(row.messages) ||
    !row.messages.every(isDirectChatMessage)
  ) {
    return null;
  }
  const createdAt = Date.parse(row.created_at);
  const updatedAt = Date.parse(row.updated_at);
  return {
    id: row.id,
    title:
      typeof row.title === "string" && row.title.trim()
        ? row.title
        : "New chat",
    createdAt: Number.isNaN(createdAt) ? Date.now() : createdAt,
    updatedAt: Number.isNaN(updatedAt) ? Date.now() : updatedAt,
    messages: row.messages.map((message) => ({
      ...message,
      pending: false,
    })),
  };
}

export async function listDirectChatSessionsRemote(): Promise<
  DirectChatSession[]
> {
  if (!isSupabaseConfigured) return [];
  const response = await fetch(
    `${tableUrl()}?select=id,title,backend_id,messages,created_at,updated_at&backend_id=eq.${DIRECT_CHAT_BACKEND_ID}&order=updated_at.desc&limit=${REMOTE_LIMIT}`,
    { headers: await authHeaders() },
  );
  if (!response.ok) {
    throw new Error(`Supabase chat history read failed (${response.status})`);
  }
  const rows = (await response.json()) as ConversationRow[];
  return rows
    .map(toSession)
    .filter((session): session is DirectChatSession => session !== null);
}

export async function saveDirectChatSessionRemote(
  session: DirectChatSession,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  const response = await fetch(tableUrl(), {
    method: "POST",
    headers: {
      ...(await authHeaders()),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([
      {
        id: session.id,
        title: session.title,
        backend_id: DIRECT_CHAT_BACKEND_ID,
        messages: session.messages,
        created_at: new Date(session.createdAt).toISOString(),
        updated_at: new Date(session.updatedAt).toISOString(),
      },
    ]),
  });
  if (!response.ok) {
    throw new Error(`Supabase chat history write failed (${response.status})`);
  }
}

export async function deleteDirectChatSessionRemote(id: string): Promise<void> {
  deletedSessions.add(id);
  pendingSaves.delete(id);
  if (!isSupabaseConfigured) return;
  const response = await fetch(
    `${tableUrl()}?id=eq.${encodeURIComponent(id)}&backend_id=eq.${DIRECT_CHAT_BACKEND_ID}`,
    { method: "DELETE", headers: await authHeaders() },
  );
  if (!response.ok) {
    throw new Error(`Supabase chat history delete failed (${response.status})`);
  }
}

export function mergeDirectChatSessions(
  local: DirectChatSession[],
  remote: DirectChatSession[],
): DirectChatSession[] {
  const byId = new Map(local.map((session) => [session.id, session]));
  for (const candidate of remote) {
    const current = byId.get(candidate.id);
    if (
      !current ||
      candidate.updatedAt > current.updatedAt ||
      (candidate.updatedAt === current.updatedAt &&
        candidate.messages.length >= current.messages.length)
    ) {
      byId.set(candidate.id, candidate);
    }
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * A chat written while offline (or before the account existed) is newer than
 * its account row. Push it up on the next successful read so a device switch
 * cannot drop it.
 */
export function queueNewerLocalSessions(
  local: DirectChatSession[],
  remote: DirectChatSession[],
): void {
  const remoteById = new Map(remote.map((session) => [session.id, session]));
  for (const session of local) {
    if (session.messages.length === 0) continue;
    const accountCopy = remoteById.get(session.id);
    if (!accountCopy || session.updatedAt > accountCopy.updatedAt) {
      queueDirectChatSessionSave(session);
    }
  }
}

/** Merge the account copy into the local cache and return the newest list. */
export async function loadDirectChatSessions(): Promise<DirectChatSession[]> {
  const local = readDirectChatSessions();
  try {
    const remote = await listDirectChatSessionsRemote();
    queueNewerLocalSessions(local, remote);
    const merged = mergeDirectChatSessions(local, remote);
    writeDirectChatSessions(merged, false);
    return merged;
  } catch {
    return local;
  }
}

export async function getDirectChatSessionRemote(
  sessionId: string,
): Promise<DirectChatSession | null> {
  if (!isSupabaseConfigured) return null;
  const response = await fetch(
    `${tableUrl()}?select=id,title,backend_id,messages,created_at,updated_at&id=eq.${encodeURIComponent(sessionId)}&backend_id=eq.${DIRECT_CHAT_BACKEND_ID}&limit=1`,
    { headers: await authHeaders() },
  );
  if (!response.ok) return null;
  const rows = (await response.json()) as ConversationRow[];
  return rows[0] ? toSession(rows[0]) : null;
}

const pendingSaves = new Map<string, DirectChatSession>();
const runningSaves = new Set<string>();
const deletedSessions = new Set<string>();
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry(): void {
  if (retryTimer || typeof window === "undefined") return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    for (const id of [...pendingSaves.keys()]) void drainSave(id);
  }, 5_000);
}

async function drainSave(id: string): Promise<void> {
  if (runningSaves.has(id)) return;
  runningSaves.add(id);
  try {
    while (pendingSaves.has(id)) {
      const next = pendingSaves.get(id);
      if (!next) break;
      pendingSaves.delete(id);
      try {
        await saveDirectChatSessionRemote(next);
      } catch {
        // Keep the newest snapshot and retry after the connection recovers.
        if (!pendingSaves.has(id)) pendingSaves.set(id, next);
        scheduleRetry();
        break;
      }
    }
  } finally {
    runningSaves.delete(id);
  }
}

/**
 * Serialize writes per session so a fast stream cannot land an older partial
 * transcript after the final one.
 */
export function queueDirectChatSessionSave(session: DirectChatSession): void {
  if (!isSupabaseConfigured) return;
  if (deletedSessions.has(session.id)) return;
  pendingSaves.set(session.id, session);
  void drainSave(session.id);
}

export function flushDirectChatSaves(): void {
  for (const id of [...pendingSaves.keys()]) void drainSave(id);
}

if (typeof window !== "undefined") {
  window.addEventListener("online", flushDirectChatSaves);
  window.addEventListener("focus", flushDirectChatSaves);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushDirectChatSaves();
  });
}
