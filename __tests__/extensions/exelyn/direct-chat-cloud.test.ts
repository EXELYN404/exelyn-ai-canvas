import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DirectChatSession } from "#/extensions/exelyn/direct-chat-store";

vi.mock("#/extensions/exelyn/config", () => ({
  EXELYN_SUPABASE_URL: "https://example.supabase.co",
  EXELYN_SUPABASE_ANON_KEY: "anon-key",
  isSupabaseConfigured: true,
}));

vi.mock("#/extensions/exelyn/supabase-auth", () => ({
  getAccessToken: vi.fn(async () => "user-token"),
}));

import {
  deleteDirectChatSessionRemote,
  listDirectChatSessionsRemote,
  mergeDirectChatSessions,
  saveDirectChatSessionRemote,
} from "#/extensions/exelyn/direct-chat-cloud";

const session: DirectChatSession = {
  id: "chat-1",
  title: "Rencana penelitian",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_100_000,
  messages: [
    { id: "m1", role: "user", content: "Halo", createdAt: 1_700_000_000_000 },
    {
      id: "m2",
      role: "assistant",
      content: "Hai!",
      createdAt: 1_700_000_001_000,
    },
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("direct chat account storage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("reads only this account's direct chats in newest-first order", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse([
          {
            id: session.id,
            title: session.title,
            backend_id: "direct-chat",
            messages: session.messages,
            created_at: new Date(session.createdAt).toISOString(),
            updated_at: new Date(session.updatedAt).toISOString(),
          },
        ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const rows = await listDirectChatSessionsRemote();

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: session.id,
      title: session.title,
      messages: session.messages,
    });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("backend_id=eq.direct-chat");
    expect(url).toContain("order=updated_at.desc");
  });

  it("writes the typed transcript with the direct-chat marker", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(null, 201),
    );
    vi.stubGlobal("fetch", fetchMock);

    await saveDirectChatSessionRemote(session);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer user-token",
    });
    expect(JSON.parse(String(init.body))).toEqual([
      expect.objectContaining({
        id: session.id,
        backend_id: "direct-chat",
        title: session.title,
        messages: session.messages,
      }),
    ]);
  });

  it("deletes by id and keeps the direct-chat marker in the filter", async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(null, 200),
    );
    vi.stubGlobal("fetch", fetchMock);

    await deleteDirectChatSessionRemote(session.id);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`id=eq.${session.id}`);
    expect(url).toContain("backend_id=eq.direct-chat");
    expect(init.method).toBe("DELETE");
  });

  it("merges by id, keeping local-only chats and the newest copy", () => {
    const local: DirectChatSession = {
      ...session,
      id: "local-only",
      updatedAt: 5,
    };
    const olderRemote: DirectChatSession = {
      ...session,
      id: "shared",
      updatedAt: 1,
    };
    const newerRemote: DirectChatSession = {
      ...session,
      id: "shared",
      title: "Judul baru",
      updatedAt: 10,
    };

    const merged = mergeDirectChatSessions([local, olderRemote], [newerRemote]);

    expect(merged.map((item) => item.id)).toEqual(["shared", "local-only"]);
    expect(merged[0].title).toBe("Judul baru");
  });
});
