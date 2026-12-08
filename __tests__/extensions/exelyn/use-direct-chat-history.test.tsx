import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  createDirectChatSession,
  readDirectChatSessions,
} from "#/extensions/exelyn/direct-chat-store";
import {
  deleteDirectChatSessionRemote,
  listDirectChatSessionsRemote,
} from "#/extensions/exelyn/direct-chat-cloud";
import { useDirectChatHistory } from "#/extensions/exelyn/use-direct-chat-history";

vi.mock("#/extensions/exelyn/direct-chat-cloud", async () => {
  const actual = await vi.importActual<
    typeof import("#/extensions/exelyn/direct-chat-cloud")
  >("#/extensions/exelyn/direct-chat-cloud");
  return {
    ...actual,
    listDirectChatSessionsRemote: vi.fn(),
    deleteDirectChatSessionRemote: vi.fn(),
  };
});

const listRemoteMock = vi.mocked(listDirectChatSessionsRemote);
const deleteRemoteMock = vi.mocked(deleteDirectChatSessionRemote);

describe("useDirectChatHistory", () => {
  beforeEach(() => {
    localStorage.clear();
    listRemoteMock.mockReset();
    deleteRemoteMock.mockReset();
  });

  it("merges account chats with the local cache", async () => {
    const local = createDirectChatSession();
    listRemoteMock.mockResolvedValue([
      {
        id: "chat-account",
        title: "Dari akun",
        createdAt: 1,
        updatedAt: 2,
        messages: [{ id: "m1", role: "user", content: "Halo", createdAt: 1 }],
      },
    ]);

    const { result } = renderHook(() => useDirectChatHistory());

    await waitFor(() => expect(result.current.sessions).toHaveLength(2));
    expect(result.current.sessions.map((item) => item.id)).toContain(local.id);
    expect(result.current.sessions.map((item) => item.id)).toContain(
      "chat-account",
    );
  });

  it("deletes locally and in the account only when asked", async () => {
    const session = createDirectChatSession();
    listRemoteMock.mockResolvedValue([]);

    const { result } = renderHook(() => useDirectChatHistory());
    await waitFor(() => expect(result.current.sessions).toHaveLength(1));

    await act(async () => {
      await result.current.remove(session.id);
    });

    expect(readDirectChatSessions()).toHaveLength(0);
    expect(result.current.sessions).toHaveLength(0);
    expect(deleteRemoteMock).toHaveBeenCalledWith(session.id);
  });
});
