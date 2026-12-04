import { Readable } from "node:stream";

export const COARENA_BASE = (
  process.env.COARENA_BASE_URL || "https://coarena.ai/api/v1"
).replace(/\/+$/, "");
export const COARENA_KEY = process.env.COARENA_API_KEY || "";
export const COARENA_KEYS = (process.env.COARENA_API_KEYS || COARENA_KEY || "")
  .split(",")
  .map((key) => key.trim())
  .filter(Boolean);
export const PROXY_KEY = process.env.LLM_PROXY_KEY || "";
const RAW_MODELS = process.env.COARENA_MODELS || "exelyn-v2=gpt-6-luna";
const RAW_FALLBACKS = process.env.COARENA_FALLBACK_MODELS || "";
export const PUBLIC_MODEL = process.env.LLM_MODEL || "openai/exelyn-v2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "*",
};

export function applyCors(res) {
  for (const [key, value] of Object.entries(CORS)) res.setHeader(key, value);
}

export function sendJson(res, body, status = 200) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  applyCors(res);
  res.end(JSON.stringify(body));
}

export function parseModels(raw) {
  const models = [];
  const aliases = {};
  for (const entry of String(raw).split(",")) {
    const [publicRaw, ...rest] = entry.split("=");
    const name = (publicRaw || "").trim();
    const upstream = rest.join("=").trim() || name;
    if (!name) continue;
    models.push(name);
    if (upstream !== name) aliases[name] = upstream;
  }
  return { models, aliases };
}

const parsed = parseModels(RAW_MODELS);
export const models = parsed.models;
export const aliases = parsed.aliases;
export const publicId =
  models[0] ||
  String(PUBLIC_MODEL)
    .replace(/^openai\//, "")
    .trim();

export function bareModel(model) {
  return String(model || "")
    .replace(/^openai\//, "")
    .trim();
}

export function upstreamModel(model) {
  const bare = bareModel(model);
  return aliases[bare] || bare;
}

export const fallbackModels = String(RAW_FALLBACKS)
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);

function csv(value) {
  return String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function provider(name, baseEnv, baseDefault, keyEnvs, modelsEnv, modelsDefault) {
  const key = keyEnvs.map((env) => process.env[env]).find(Boolean) || "";
  return {
    name,
    base: (process.env[baseEnv] || baseDefault).replace(/\/+$/, ""),
    key,
    models: csv(process.env[modelsEnv] || modelsDefault),
  };
}

export const KILO = provider(
  "kilo",
  "KILO_BASE_URL",
  "https://api.kilo.ai/api/openrouter",
  ["KILO_API_KEY", "LLM_API_KEY"],
  "KILO_MODELS",
  "kilo-auto/free",
);
export const GROQ = provider(
  "groq",
  "GROQ_BASE_URL",
  "https://api.groq.com/openai/v1",
  ["GROQ_API_KEY"],
  "GROQ_MODELS",
  "openai/gpt-oss-120b",
);
export const GITHUB_MODELS = provider(
  "github-models",
  "GITHUB_MODELS_BASE_URL",
  "https://models.github.ai/inference",
  ["GITHUB_MODELS_TOKEN", "GITHUB_TOKEN"],
  "GITHUB_MODELS_MODELS",
  "openai/gpt-4o-mini",
);
export const OPENAI = provider(
  "openai",
  "OPENAI_BASE_URL",
  "https://api.openai.com/v1",
  ["OPENAI_API_KEY"],
  "OPENAI_MODELS",
  "gpt-4.1-mini",
);
export const HF_ROUTER = provider(
  "hf-router",
  "HF_ROUTER_BASE_URL",
  "https://router.huggingface.co/v1",
  ["HF_ROUTER_API_KEY", "HF_TOKEN"],
  "HF_ROUTER_MODELS",
  "",
);

// Chain order after the Coarena keys: Kilo, Groq, GitHub Models, then
// optional OpenAI and HF Router. A provider without a key or model is skipped.
export const EXTRA_PROVIDERS = [
  KILO,
  GROQ,
  GITHUB_MODELS,
  OPENAI,
  HF_ROUTER,
].filter((entry) => entry.key && entry.models.length);

export function providerSummary() {
  const summary = COARENA_KEYS.map((_, index) => ({
    name: index === 0 ? "coarena" : `coarena-${index + 1}`,
    models: models.map((id) => upstreamModel(id)),
  }));
  for (const entry of EXTRA_PROVIDERS) {
    summary.push({ name: entry.name, models: entry.models });
  }
  return summary;
}

export function buildAttempts(requestedModel) {
  const coarenaModel = upstreamModel(requestedModel || publicId);
  const attempts = [];
  for (const [index, key] of COARENA_KEYS.entries()) {
    attempts.push({
      provider: index === 0 ? "coarena" : `coarena-${index + 1}`,
      base: COARENA_BASE,
      key,
      model: coarenaModel,
      coarena: true,
    });
  }
  for (const model of fallbackModels) {
    if (!COARENA_KEYS.length) break;
    attempts.push({
      provider: "coarena",
      base: COARENA_BASE,
      key: COARENA_KEYS[0],
      model,
      coarena: true,
    });
  }
  for (const entry of EXTRA_PROVIDERS) {
    for (const model of entry.models) {
      attempts.push({
        provider: entry.name,
        base: entry.base,
        key: entry.key,
        model,
        coarena: false,
      });
    }
  }
  return attempts;
}

// LiteLLM-specific fields that non-Coarena gateways may reject.
const NON_COARENA_FIELDS = [
  "reasoning_effort",
  "reasoning_summary",
  "prompt_cache_retention",
  "extended_thinking_budget",
  "enable_encrypted_reasoning",
  "caching_prompt",
  "drop_params",
  "native_tool_calling",
  "force_string_serializer",
  "inline_image_urls",
  "custom_tokenizer",
  "log_completions",
  "log_completions_to_file",
  "log_completions_folder",
  "usage_id",
  "litellm_extra_body",
  "api_mode",
  "capability_overrides",
  "model_canonical_name",
  "input_cost_per_token",
  "output_cost_per_token",
];

// A tool call the model made but never got a result for (an interrupted run)
// still needs an answer, otherwise OpenAI-compatible gateways reject the whole
// history with "insufficient tool messages following tool_calls message".
const MISSING_TOOL_RESULT =
  "Tool call was interrupted before it returned a result.";

function isBlankMessage(message) {
  if (!message || typeof message !== "object") return false;
  if (message.role !== "assistant") return false;
  if (Array.isArray(message.tool_calls) && message.tool_calls.length) {
    return false;
  }
  if (message.function_call) return false;
  const content = message.content;
  if (Array.isArray(content)) return content.length === 0;
  return content === undefined || content === null || !String(content).trim();
}

function toolContent(content) {
  if (typeof content === "string") return content;
  if (content === undefined || content === null) return "";
  try {
    return JSON.stringify(content);
  } catch {
    return String(content);
  }
}

// An orphaned tool result would be rejected as "a tool message must follow the
// assistant message whose tool_calls it answers". Replaying it as user text
// keeps the observation without breaking the contract.
function asUserMessage(message) {
  const label = message.name ? ` (${message.name})` : "";
  return {
    role: "user",
    content: `Tool output${label}:\n${toolContent(message.content)}`,
  };
}

/**
 * Make a chat-completions history satisfy the OpenAI tool-calling contract:
 * every assistant `tool_calls` turn is answered by one `tool` message per call,
 * and every `tool` message answers the assistant turn right before it.
 *
 * LiteLLM-backed gateways (Coarena) validate this strictly and reject the
 * request before the model sees it, so repair happens here for every provider
 * in the chain.
 */
export function sanitizeToolMessages(messages) {
  if (!Array.isArray(messages)) return messages;

  const cleaned = messages.filter((message) => !isBlankMessage(message));
  const result = [];
  let pending = null;

  const closePending = () => {
    if (!pending) return;
    for (const id of pending.ids) {
      if (!pending.answered.has(id)) {
        result.push({
          role: "tool",
          tool_call_id: id,
          content: MISSING_TOOL_RESULT,
        });
      }
    }
    pending = null;
  };

  for (const message of cleaned) {
    if (message && message.role === "tool") {
      const id = message.tool_call_id;
      if (pending && id && pending.ids.has(id) && !pending.answered.has(id)) {
        result.push(message);
        pending.answered.add(id);
        if (pending.answered.size === pending.ids.size) pending = null;
      } else {
        result.push(asUserMessage(message));
      }
      continue;
    }

    closePending();
    result.push(message);

    if (message && message.role === "assistant") {
      const ids = (Array.isArray(message.tool_calls) ? message.tool_calls : [])
        .map((call) => call && call.id)
        .filter(Boolean);
      if (ids.length) pending = { ids: new Set(ids), answered: new Set() };
    }
  }

  closePending();
  return result;
}

export function requestBodyFor(attempt, payload) {
  const body = { ...payload, model: attempt.model };
  if (Array.isArray(body.messages)) {
    body.messages = sanitizeToolMessages(body.messages);
  }
  if (!attempt.coarena) {
    for (const key of NON_COARENA_FIELDS) delete body[key];
  }
  return body;
}

export function providerHeaders(attempt) {
  const headers = {
    Authorization: `Bearer ${attempt.key}`,
    "Content-Type": "application/json",
    "Accept-Encoding": "identity",
  };
  if (attempt.provider === "kilo") {
    headers["HTTP-Referer"] = "https://exelyn-ai-cloud.vercel.app";
    headers["X-Title"] = "EXELYN AI";
  }
  if (attempt.provider === "github-models") {
    headers["Accept"] = "application/vnd.github+json";
    headers["X-GitHub-Api-Version"] = "2022-11-28";
  }
  return headers;
}

export function authorized(req) {
  if (!PROXY_KEY) return false;
  const header = req.headers.authorization || "";
  const supplied = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  return supplied === PROXY_KEY;
}

export function retryAfterMs(response) {
  const ms = Number(response.headers.get("retry-after-ms"));
  if (Number.isFinite(ms) && ms > 0) return ms;
  const seconds = Number(response.headers.get("retry-after"));
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const reset = String(
    response.headers.get("x-ratelimit-reset-requests") || "",
  ).trim();
  const match = reset.match(/^(\d+(?:\.\d+)?)s$/);
  if (match) return Number(match[1]) * 1000;
  return null;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isRetryableStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

export function relayUpstream(res, upstream, extra = {}) {
  res.statusCode = upstream.status;
  for (const [key, value] of upstream.headers) {
    const name = key.toLowerCase();
    if (
      name === "content-length" ||
      name === "content-encoding" ||
      name === "transfer-encoding" ||
      name === "connection"
    ) {
      continue;
    }
    try {
      res.setHeader(key, value);
    } catch {
      // Ignore headers the Node runtime refuses to forward.
    }
  }
  applyCors(res);
  for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
  if (upstream.body) {
    Readable.fromWeb(upstream.body).pipe(res);
  } else {
    res.end();
  }
}
