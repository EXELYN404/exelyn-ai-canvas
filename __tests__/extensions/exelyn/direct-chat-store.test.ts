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
