import { randomUUID } from "#/utils/random-uuid";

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

function makeId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

function isMessage(value: unknown): value is DirectChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<DirectChatMessage>;
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    typeof message.createdAt === "number"
  );
}

function isSession(value: unknown): value is DirectChatSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<DirectChatSession>;
  return (
    typeof session.id === "string" &&
    typeof session.title === "string" &&
    typeof session.createdAt === "number" &&
    typeof session.updatedAt === "number" &&
    Array.isArray(session.messages) &&
    session.messages.every(isMessage)
  );
}

export function readDirectChatSessions(): DirectChatSession[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isSession)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SESSIONS);
  } catch {
    return [];
  }
}

function writeDirectChatSessions(sessions: DirectChatSession[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    // Private mode or a full quota: the in-memory session still works.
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
