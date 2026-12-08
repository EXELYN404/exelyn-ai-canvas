import { afterEach, describe, expect, it, vi } from "vitest";
import { chatCompletion } from "../cloudflare-worker/telegram.js";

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
