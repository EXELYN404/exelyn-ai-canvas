import { beforeEach, describe, expect, it } from "vitest";
import {
  appendDirectChatMessage,
  createDirectChatSession,
  getDirectChatSession,
  readDirectChatSessions,
  updateDirectChatMessage,
} from "#/extensions/exelyn/direct-chat-store";

function message(role: "user" | "assistant", content: string) {
  return {
    id: `${role}-${Math.random().toString(36).slice(2)}`,
    role,
    content,
    createdAt: Date.now(),
  } as const;
}

describe("direct chat store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("persists a new chat session and restores it", () => {
    const session = createDirectChatSession();

    expect(readDirectChatSessions()).toHaveLength(1);
    expect(getDirectChatSession(session.id)?.title).toBe("New chat");
  });

  it("keeps the transcript and derives the title from the first user message", () => {
    const session = createDirectChatSession();
    const user = message("user", "Bagaimana cara membuat tabel?");
    const assistant = message("assistant", "");

    appendDirectChatMessage(session.id, user);
    appendDirectChatMessage(session.id, assistant);
    const updated = updateDirectChatMessage(session.id, assistant.id, {
      content: "Gunakan tabel markdown.",
      pending: false,
    });

    expect(updated?.title).toBe("Bagaimana cara membuat tabel?");
    expect(updated?.messages.map((item) => item.content)).toEqual([
      "Bagaimana cara membuat tabel?",
      "Gunakan tabel markdown.",
    ]);
    expect(getDirectChatSession(session.id)?.messages).toHaveLength(2);
  });

  it("keeps earlier sessions when a new chat starts", () => {
    const first = createDirectChatSession();
    appendDirectChatMessage(first.id, message("user", "Percakapan pertama"));
    const second = createDirectChatSession();

    const sessions = readDirectChatSessions();

    expect(sessions.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(getDirectChatSession(first.id)?.title).toBe("Percakapan pertama");
  });
});

describe("direct chat account scoping", () => {
  const sessionKey = "exelyn.session.v1";
  const scopedKey = (userId: string) =>
    `exelyn.direct-chat.sessions.v1:${userId}`;

  function signIn(userId: string) {
    localStorage.setItem(
      sessionKey,
      JSON.stringify({
        accessToken: "token",
        refreshToken: "refresh",
        expiresAt: Date.now() + 3600_000,
        user: { id: userId, email: null, name: null, avatarUrl: null },
      }),
    );
  }

  beforeEach(() => {
    localStorage.clear();
  });

  it("keeps one account's chats out of another account's cache", () => {
    signIn("user-a");
    const first = createDirectChatSession();
    appendDirectChatMessage(first.id, message("user", "Milik A"));

    signIn("user-b");
    expect(readDirectChatSessions()).toHaveLength(0);

    signIn("user-a");
    expect(readDirectChatSessions()).toHaveLength(1);
    expect(readDirectChatSessions()[0].title).toBe("Milik A");
  });

  it("migrates the pre-account cache into the first signed-in account", () => {
    const legacy = createDirectChatSession();
    localStorage.removeItem(`exelyn.direct-chat.sessions.v1:anonymous`);
    localStorage.setItem(
      "exelyn.direct-chat.sessions.v1",
      JSON.stringify([legacy]),
    );

    signIn("user-a");

    expect(readDirectChatSessions().map((item) => item.id)).toEqual([
      legacy.id,
    ]);
    expect(localStorage.getItem("exelyn.direct-chat.sessions.v1")).toBeNull();
    expect(localStorage.getItem(scopedKey("user-a"))).not.toBeNull();
  });
});
