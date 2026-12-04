import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";

process.env.LLM_PROXY_KEY = "proxy-key";
process.env.COARENA_API_KEYS = "coarena-key";
process.env.COARENA_API_KEY = "";
process.env.KILO_API_KEY = "";
process.env.GROQ_API_KEY = "";
process.env.GITHUB_MODELS_TOKEN = "";
process.env.OPENAI_API_KEY = "";
process.env.HF_ROUTER_API_KEY = "";
process.env.HF_TOKEN = "";

const { default: handler } = await import("../api/v1/chat/completions.js");

function makeResponse() {
  const res = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  res.statusCode = 200;
  res.setHeader = () => {};
  res.done = new Promise((resolve) => res.on("finish", resolve));
  return res;
}

test("the proxy repairs the history the gateway rejected instead of forwarding it", async () => {
  let sent = null;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(init.body);
    return new Response(
      JSON.stringify({ choices: [{ message: { content: "ok" } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const res = makeResponse();
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer proxy-key" },
      body: {
        model: "openai/exelyn-v2",
        stream: false,
        messages: [
          { role: "user", content: "check the repo" },
          { role: "assistant", content: "I will look." },
          {
            role: "tool",
            tool_call_id: "call_e34fc6a677d14d7dea9e543f5286c6dc7",
            content: "gh: not found",
          },
        ],
      },
    },
    res,
  );
  await res.done;

  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    sent.messages.map((message) => message.role),
    ["user", "assistant", "user"],
  );
  assert.match(sent.messages[2].content, /not found/);
});
