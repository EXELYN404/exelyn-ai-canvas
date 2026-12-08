import { randomUUID } from "#/utils/random-uuid";
import { getSession } from "./supabase-auth";

export type DirectChatRole = "user" | "assistant";

export interface DirectChatMessage {
  id: string;
  role: DirectChatRole;
  content: string;
  createdAt: number;
  pending?: boolean;
}

export interface DirectChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: DirectChatMessage[];
}

const STORAGE_KEY = "exelyn.direct-chat.sessions.v1";
const LEGACY_STORAGE_KEY = STORAGE_KEY;
export const DIRECT_CHAT_STORAGE_EVENT = "exelyn:direct-chat-changed";
const MAX_SESSIONS = 40;
const MAX_MESSAGES_PER_SESSION = 200;
const NEW_CHAT_TITLE = "New chat";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Local storage is only a cache. The account copy in Supabase is the source of
 * truth, so the cache must never mix one signed-in user's chats with another's.
 */
function scopedStorageKey(): string {
  const userId = getSession()?.user.id ?? "anonymous";
  return `${STORAGE_KEY}:${userId}`;
}

function migrateLegacySessions(store: Storage): void {
  const scopedKey = scopedStorageKey();
  if (store.getItem(scopedKey) !== null) return;
  const legacy = store.getItem(LEGACY_STORAGE_KEY);
  if (legacy === null) return;
  store.setItem(scopedKey, legacy);
  store.removeItem(LEGACY_STORAGE_KEY);
}

function makeId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function isDirectChatMessage(
  value: unknown,
): value is DirectChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<DirectChatMessage>;
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    typeof message.createdAt === "number"
  );
}

export function isDirectChatSession(
  value: unknown,
): value is DirectChatSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<DirectChatSession>;
  return (
    typeof session.id === "string" &&
    typeof session.title === "string" &&
    typeof session.createdAt === "number" &&
    typeof session.updatedAt === "number" &&
    Array.isArray(session.messages) &&
    session.messages.every(isDirectChatMessage)
  );
}

export function readDirectChatSessions(): DirectChatSession[] {
  const store = storage();
  if (!store) return [];
  try {
    migrateLegacySessions(store);
    const parsed = JSON.parse(store.getItem(scopedStorageKey()) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isDirectChatSession)
      .map((session) => ({
        ...session,
        // A stream interrupted by a reload must not look like it is still
        // typing forever.
        messages: session.messages.map((message) => ({
          ...message,
          pending: false,
        })),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SESSIONS);
  } catch {
    return [];
  }
}

export function writeDirectChatSessions(
  sessions: DirectChatSession[],
  notify = true,
): void {
  const store = storage();
  if (!store) return;
  try {
    migrateLegacySessions(store);
    store.setItem(
      scopedStorageKey(),
      JSON.stringify(sessions.slice(0, MAX_SESSIONS)),
    );
    if (notify) window.dispatchEvent(new Event(DIRECT_CHAT_STORAGE_EVENT));
  } catch {
    // Private mode or a full quota: the account copy still carries the chat.
  }
}

export function getDirectChatSession(
  sessionId: string,
): DirectChatSession | null {
  return (
    readDirectChatSessions().find((session) => session.id === sessionId) ?? null
  );
}

export function createDirectChatSession(): DirectChatSession {
  const now = Date.now();
  const session: DirectChatSession = {
    id: makeId("chat"),
    title: NEW_CHAT_TITLE,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  writeDirectChatSessions([session, ...readDirectChatSessions()]);
  return session;
}

export function saveDirectChatSession(session: DirectChatSession): void {
  const sessions = readDirectChatSessions();
  const next = {
    ...session,
    messages: session.messages.slice(-MAX_MESSAGES_PER_SESSION),
  };
  const index = sessions.findIndex((item) => item.id === session.id);
  if (index === -1) sessions.unshift(next);
  else sessions[index] = next;
  sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  writeDirectChatSessions(sessions);
}

export function titleFromMessage(text: string): string {
  const title = text
    .replace(/[#*_`>~[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return NEW_CHAT_TITLE;
  return title.length > 56 ? `${title.slice(0, 55)}…` : title;
}

export function appendDirectChatMessage(
  sessionId: string,
  message: DirectChatMessage,
): DirectChatSession | null {
  const session = getDirectChatSession(sessionId);
  if (!session) return null;
  const messages = [...session.messages, message].slice(
    -MAX_MESSAGES_PER_SESSION,
  );
  const next: DirectChatSession = {
    ...session,
    title:
      session.title === NEW_CHAT_TITLE && message.role === "user"
        ? titleFromMessage(message.content)
        : session.title,
    messages,
    updatedAt: Date.now(),
  };
  saveDirectChatSession(next);
  return next;
}

export function updateDirectChatMessage(
  sessionId: string,
  messageId: string,
  patch: Partial<Pick<DirectChatMessage, "content" | "pending">>,
): DirectChatSession | null {
  const session = getDirectChatSession(sessionId);
  if (!session) return null;
  const messages = session.messages.map((message) =>
    message.id === messageId ? { ...message, ...patch } : message,
  );
  const next: DirectChatSession = {
    ...session,
    messages,
    updatedAt: Date.now(),
  };
  saveDirectChatSession(next);
  return next;
}

export function deleteDirectChatSession(sessionId: string): void {
  writeDirectChatSessions(
    readDirectChatSessions().filter((session) => session.id !== sessionId),
  );
}
