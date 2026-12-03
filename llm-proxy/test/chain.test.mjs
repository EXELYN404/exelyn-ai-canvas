import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";

process.env.LLM_PROXY_KEY = "proxy-key";
process.env.COARENA_API_KEYS = "key-one,key-two";
process.env.COARENA_API_KEY = "";
process.env.COARENA_MODELS = "exelyn-v2=gpt-6-luna";
process.env.COARENA_FALLBACK_MODELS = "";
process.env.KILO_API_KEY = "kilo-key";
process.env.GROQ_API_KEY = "";
process.env.GITHUB_MODELS_TOKEN = "github-key";
process.env.OPENAI_API_KEY = "";
process.env.HF_TOKEN = "";
process.env.HF_ROUTER_API_KEY = "";

const { default: handler } = await import("../api/v1/chat/completions.js");

const payload = {
  model: "openai/exelyn-v2",
  messages: [{ role: "user", content: "hi" }],
  stream: false,
};

function makeResponse() {
  const chunks = [];
  const res = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.statusCode = 200;
  res.headers = {};
  res.setHeader = (name, value) => {
    res.headers[name.toLowerCase()] = String(value);
  };
  res.text = () => Buffer.concat(chunks).toString("utf8");
  res.done = new Promise((resolve) => res.on("finish", resolve));
  return res;
}

function makeRequest() {
  return {
    method: "POST",
    headers: { authorization: "Bearer proxy-key" },
    body: payload,
  };
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test("a rate-limited account falls through to the next Coarena account", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(init.headers.Authorization);
    if (init.headers.Authorization === "Bearer key-one") {
      return json(429, { error: "limit" }, { "retry-after-ms": "1" });
    }
    return json(200, { choices: [{ message: { content: "ok" } }] });
  };

  const res = makeResponse();
  await handler(makeRequest(), res);
  await res.done;

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["x-exelyn-provider"], "coarena-2");
  assert.equal(res.headers["x-exelyn-fallback"], "coarena-2:gpt-6-luna");
  assert.equal(calls.length, 2);
});

test("a broken fallback does not hide the primary rate limit", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push(url);
    if (url.includes("coarena.ai")) {
      return json(429, { error: "limit" }, { "retry-after-ms": "1" });
    }
    if (url.includes("kilo.ai")) {
      return json(401, { error: "invalid key" });
    }
    // GitHub Models answering a placeholder instead of a completion.
    return new Response("OK", {
      status: 200,
      headers: { "content-type": "text/plain" },
    });
  };

  const res = makeResponse();
  await handler(makeRequest(), res);
  await res.done;

  assert.equal(res.statusCode, 429);
  assert.match(res.headers["x-exelyn-provider"], /^coarena/);
  assert.equal(
    res.headers["x-exelyn-last-provider"],
    "github-models:openai/gpt-4o-mini",
  );
  assert.equal(res.headers["x-exelyn-last-status"], "502");
  assert.equal(calls.filter((url) => url.includes("kilo.ai")).length, 1);
  assert.equal(calls.filter((url) => url.includes("github.ai")).length, 1);
});

test("a real client error from the primary is returned immediately", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return json(400, { error: { message: "bad request" } });
  };

  const res = makeResponse();
  await handler(makeRequest(), res);
  await res.done;

  assert.equal(res.statusCode, 400);
  assert.equal(calls, 1);
});
