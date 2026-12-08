import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chatCompletion,
  handleTelegram,
} from "../cloudflare-worker/telegram.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("chatCompletion", () => {
  it("calls the LLM proxy and returns the assistant text", async () => {
    let captured;
    globalThis.fetch = vi.fn(async (url, init) => {
      captured = { url, init };
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Halo, saya EXELYN AI." } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const text = await chatCompletion(
      {
        LLM_PROXY_BASE_URL: "https://proxy.test/api/v1",
        LLM_PROXY_KEY: "secret",
        LLM_MODEL: "openai/exelyn-v2",
      },
      [{ role: "user", content: "Halo" }],
    );

    expect(text).toBe("Halo, saya EXELYN AI.");
    expect(captured.url).toBe("https://proxy.test/api/v1/chat/completions");
    expect(captured.init.headers.authorization).toBe("Bearer secret");
    const body = JSON.parse(captured.init.body);
    expect(body.model).toBe("openai/exelyn-v2");
    expect(body.messages).toEqual([{ role: "user", content: "Halo" }]);
  });

  it("fails clearly when the proxy key is missing", async () => {
    await expect(chatCompletion({}, [])).rejects.toThrow(
      "LLM proxy belum dikonfigurasi",
    );
  });
});

describe("handleTelegram", () => {
  it("answers a plain message through the fast LLM path, not the agent server", async () => {
    const calls = [];
    globalThis.fetch = vi.fn(async (url, init) => {
      const href = String(url);
      calls.push(href);
      if (href.endsWith("/chat/completions")) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "Halo dari EXELYN AI." } }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (href.includes("api.telegram.org")) {
        return new Response(
          JSON.stringify({ ok: true, result: { message_id: 42 } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      throw new Error(`unexpected fetch: ${href}`);
    });

    const pending = [];
    const request = new Request("https://canvas.test/api/telegram/webhook", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": "secret" },
      body: JSON.stringify({
        message: {
          message_id: 1,
          chat: { id: 123 },
          from: { is_bot: false },
          text: "Siapa kamu?",
        },
      }),
    });
    const response = await handleTelegram(
      request,
      {
        TELEGRAM_BOT_TOKEN: "bot-token",
        TELEGRAM_WEBHOOK_SECRET: "secret",
        TELEGRAM_ALLOWED_CHAT_IDS: "123",
        LLM_PROXY_BASE_URL: "https://proxy.test/api/v1",
        LLM_PROXY_KEY: "proxy-key",
        LLM_MODEL: "openai/exelyn-v2",
        BACKEND_BASE_URL: "https://agent.test",
      },
      { waitUntil: (promise) => pending.push(promise) },
    );

    expect(response.status).toBe(200);
    await Promise.all(pending);
    const sent = calls.filter((href) => href.includes("api.telegram.org"));
    expect(sent.length).toBeGreaterThan(0);
    expect(calls.some((href) => href.endsWith("/chat/completions"))).toBe(true);
    expect(calls.some((href) => href.includes("agent.test"))).toBe(false);
  });
});
