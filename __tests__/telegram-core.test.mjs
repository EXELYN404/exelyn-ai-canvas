import { describe, expect, it } from "vitest";
import {
  AgentApi,
  TELEGRAM_CHAT_TAG,
  chunkMarkdown,
  isAllowedChat,
  markdownToTelegramHtml,
  parseCommand,
  wantsAgent,
} from "../cloudflare-worker/telegram-core.mjs";

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

function recordingFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push({
      path: parsed.pathname + parsed.search,
      method: init.method || "GET",
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const route = routes.find((entry) =>
      typeof entry.match === "string"
        ? parsed.pathname === entry.match
        : entry.match.test(parsed.pathname),
    );
    if (!route) throw new Error(`unexpected request: ${parsed.pathname}`);
    return jsonResponse(route.body, route.status || 200);
  };
  return { calls, fetchImpl };
}

describe("parseCommand", () => {
  it("parses plain commands and strips the bot suffix", () => {
    expect(parseCommand("/new")).toEqual({ command: "new", args: "" });
    expect(parseCommand("/status@exelyn_bot now")).toEqual({
      command: "status",
      args: "now",
    });
  });

  it("returns null for ordinary chat", () => {
    expect(parseCommand("halo /new")).toBeNull();
    expect(parseCommand("")).toBeNull();
  });
});

describe("isAllowedChat", () => {
  it("denies every chat when no allowlist is configured", () => {
    expect(isAllowedChat(42, [])).toBe(false);
  });

  it("matches ids as strings", () => {
    expect(isAllowedChat(42, ["7", "42"])).toBe(true);
    expect(isAllowedChat(42, ["7"])).toBe(false);
  });
});

describe("markdownToTelegramHtml", () => {
  it("escapes user HTML and keeps the supported markup", () => {
    const html = markdownToTelegramHtml(
      "**Halo** <script>alert(1)</script>\n\n```js\nconst x = 1 < 2;\n```",
    );
    expect(html).toContain("<b>Halo</b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("<pre>const x = 1 &lt; 2;</pre>");
  });

  it("renders inline code and links", () => {
    const html = markdownToTelegramHtml(
      "Pakai `npm test` lalu buka [docs](https://example.com/a).",
    );
    expect(html).toContain("<code>npm test</code>");
    expect(html).toContain('<a href="https://example.com/a">docs</a>');
  });
});

describe("chunkMarkdown", () => {
  it("keeps every chunk under the limit", () => {
    const text = Array.from(
      { length: 200 },
      (_, index) => `baris ${index}`,
    ).join("\n");
    const chunks = chunkMarkdown(text, 400);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(400);
    expect(chunks.join("\n")).toContain("baris 199");
  });

  it("closes and reopens a fence split across chunks", () => {
    const code = Array.from(
      { length: 60 },
      (_, index) => `console.log(${index});`,
    );
    const chunks = chunkMarkdown("```js\n" + code.join("\n") + "\n```", 200);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      const fences = chunk.split("```").length - 1;
      expect(fences % 2).toBe(0);
    }
  });
});

describe("AgentApi", () => {
  it("creates a tagged conversation and sends the user message", async () => {
    const { calls, fetchImpl } = recordingFetch([
      {
        match: "/api/agent-profiles",
        body: { profiles: [{ id: "profile-1", name: "default" }] },
      },
      {
        match: "/api/conversations",
        body: { id: "conv-1" },
      },
      {
        match: "/api/conversations/conv-1/events",
        body: { ok: true },
      },
    ]);
    const api = new AgentApi({
      baseUrl: "https://control.example",
      apiKey: "secret",
      fetchImpl,
    });

    const conversation = await api.ensureConversation(123);
    await api.sendMessage(conversation.id, "halo");

    const create = calls.find(
      (call) => call.path === "/api/conversations" && call.method === "POST",
    );
    expect(create.body.tags).toEqual({ [TELEGRAM_CHAT_TAG]: "123" });
    expect(create.body.workspace).toEqual({
      kind: "LocalWorkspace",
      working_dir: "/workspace/project",
    });
    expect(create.body.agent_profile_id).toBe("profile-1");

    const send = calls.find(
      (call) => call.path === "/api/conversations/conv-1/events",
    );
    expect(send.body).toEqual({
      role: "user",
      content: [{ type: "text", text: "halo" }],
      run: true,
    });
  });

  it("reuses an existing conversation found by its chat tag", async () => {
    const { calls, fetchImpl } = recordingFetch([
      {
        match: "/api/conversations/search",
        body: {
          items: [{ id: "conv-old", tags: { [TELEGRAM_CHAT_TAG]: "9" } }],
        },
      },
    ]);
    const api = new AgentApi({
      baseUrl: "https://control.example",
      apiKey: "secret",
      fetchImpl,
    });

    const conversation = await api.ensureConversation(9);
    expect(conversation.id).toBe("conv-old");
    expect(calls.some((call) => call.path === "/api/conversations")).toBe(
      false,
    );
  });

  it("polls until the run reaches a terminal status", async () => {
    const statuses = ["running", "running", "finished"];
    let index = 0;
    const { fetchImpl } = recordingFetch([
      {
        match: "/api/conversations/conv-1",
        get body() {
          return {
            execution_status: statuses[Math.min(index++, statuses.length - 1)],
          };
        },
      },
    ]);
    const api = new AgentApi({
      baseUrl: "https://control.example",
      apiKey: "secret",
      fetchImpl,
    });

    const status = await api.waitForTurn("conv-1", {
      timeoutMs: 5000,
      intervalMs: 1,
    });
    expect(status).toBe("finished");
    expect(index).toBe(3);
  });
});

describe("wantsAgent", () => {
  it.each([
    ["Siapa kamu", false],
    ["Apa itu API?", false],
    ["Jelaskan cara install npm", false],
    ["Bagaimana cara buat file", false],
    ["Tolong ringkas teks ini", false],
    ["Buat puisi tentang bulan", false],
    ["Halo", false],
    ["Buat file index.html", true],
    ["Buat website portfolio", true],
    ["Perbaiki error di src/app.tsx", true],
    ["Jalankan test", true],
    ["Review kode ini", true],
    ["Tolong perbaiki error ini", true],
    ["Tolong buat file", true],
    ["Bisa tolong buat file?", true],
  ])("%s -> %s", (text, expected) => {
    expect(wantsAgent(text)).toBe(expected);
  });
});
