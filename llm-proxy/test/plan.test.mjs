import test from "node:test";
import assert from "node:assert/strict";

process.env.COARENA_API_KEYS = "account-one,account-two";
process.env.COARENA_API_KEY = "";
process.env.KILO_API_KEY = "kilo-key";
process.env.GROQ_API_KEY = "groq-key";
process.env.GITHUB_MODELS_TOKEN = "github-key";
process.env.OPENAI_API_KEY = "";
process.env.HF_ROUTER_API_KEY = "";
process.env.COARENA_FALLBACK_MODELS = "";

const { buildAttempts, providerSummary, requestBodyFor } = await import(
  "../api/v1/_shared.js"
);

test("the fallback chain is Coarena account 1, account 2, Kilo, Groq, GitHub Models", () => {
  const providers = providerSummary().map((provider) => provider.name);
  assert.deepEqual(providers, [
    "coarena",
    "coarena-2",
    "kilo",
    "groq",
    "github-models",
  ]);

  const attempts = buildAttempts("openai/exelyn-v2").map((attempt) => ({
    provider: attempt.provider,
    model: attempt.model,
  }));
  assert.deepEqual(attempts, [
    { provider: "coarena", model: "gpt-6-luna" },
    { provider: "coarena-2", model: "gpt-6-luna" },
    { provider: "kilo", model: "kilo-auto/free" },
    { provider: "groq", model: "openai/gpt-oss-120b" },
    { provider: "github-models", model: "openai/gpt-4o-mini" },
  ]);
});

test("non-Coarena providers get a clean OpenAI payload", () => {
  const payload = {
    model: "openai/exelyn-v2",
    messages: [{ role: "user", content: "hi" }],
    reasoning_effort: "high",
    prompt_cache_retention: "24h",
    tools: [],
  };
  const coarena = requestBodyFor(
    { coarena: true, model: "gpt-6-luna" },
    payload,
  );
  const kilo = requestBodyFor(
    { coarena: false, model: "kilo-auto/free" },
    payload,
  );
  const groq = requestBodyFor(
    { coarena: false, model: "openai/gpt-oss-120b" },
    payload,
  );

  assert.equal(coarena.reasoning_effort, "high");
  assert.equal(kilo.reasoning_effort, undefined);
  assert.equal(kilo.prompt_cache_retention, undefined);
  assert.equal(kilo.model, "kilo-auto/free");
  assert.deepEqual(kilo.tools, []);
  assert.equal(groq.reasoning_effort, undefined);
  assert.equal(groq.model, "openai/gpt-oss-120b");
});
