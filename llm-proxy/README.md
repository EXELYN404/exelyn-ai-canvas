# EXELYN LLM proxy

OpenAI-compatible proxy in front of Coarena with a provider fallback chain.

## Chain order

1. Coarena key 1 (`COARENA_API_KEY`, or the first entry of `COARENA_API_KEYS`)
2. Coarena key 2, 3, … (extra entries of `COARENA_API_KEYS`, different accounts)
3. Coarena fallback models (`COARENA_FALLBACK_MODELS`, optional)
4. Kilo (`KILO_API_KEY` / `LLM_API_KEY`, default model `kilo-auto/free`)
5. Groq (`GROQ_API_KEY`, default model `openai/gpt-oss-120b`)
6. GitHub Models (`GITHUB_MODELS_TOKEN` / `GITHUB_TOKEN`, default `openai/gpt-4o-mini`)
7. OpenAI (`OPENAI_API_KEY`, default `gpt-4.1-mini`, optional)
8. HF Router (`HF_ROUTER_API_KEY` / `HF_TOKEN`, optional)

A provider without a key or model is skipped. The proxy returns the first
non-retryable response and adds `x-exelyn-provider`, `x-exelyn-model`,
`x-exelyn-attempts`, and `x-exelyn-fallback` headers.

Any rejection from a fallback (bad key, unknown model, unsupported payload) is
treated as "this route is unusable" and the chain keeps walking. When every
provider fails, the proxy returns the primary Coarena response (a 429 the agent
retries) instead of a fallback 401 that would end the session.

## Message repair

The agent server can replay a history the OpenAI tool-calling contract rejects:
a `tool` message answering a call the assistant turn before it did not make
(after a dropped assistant turn, or when the run was interrupted and only the
result was kept). LiteLLM-backed gateways validate this strictly and answer
`messages[N] answers tool call … which the assistant message before it did not
make`, which ends the conversation.

`sanitizeToolMessages` in `api/v1/_shared.js` repairs every outgoing payload
before it reaches any provider in the chain:

- a `tool` message with no matching assistant `tool_calls` is replayed as a
  `user` message, so the observation is kept and the contract holds;
- an assistant `tool_calls` turn missing results gets a synthetic `tool`
  result per unanswered call;
- blank assistant messages between a call and its results are dropped;
- a duplicate answer to the same `tool_call_id` is replayed as `user` text.

A history that is already valid is forwarded unchanged.

## Why multiple Coarena keys must be different accounts

Coarena enforces `requests_per_minute_account=10` in addition to
`requests_per_minute_key=10`. Two keys on the same account share the account
limit, so the second key does not add capacity. A key from a different account
does.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `LLM_PROXY_KEY` | — | Bearer key the agent server sends to this proxy |
| `LLM_MODEL` | `openai/exelyn-v2` | Public model id exposed to the agent |
| `COARENA_API_KEY` | — | First Coarena key |
| `COARENA_API_KEYS` | — | Comma-separated Coarena keys, one per account |
| `COARENA_BASE_URL` | `https://coarena.ai/api/v1` | Coarena base URL |
| `COARENA_MODELS` | `exelyn-v2=gpt-6-luna` | Public model to upstream model mapping |
| `COARENA_FALLBACK_MODELS` | — | Optional extra Coarena models |
| `KILO_API_KEY` | — | Kilo key (falls back to `LLM_API_KEY`) |
| `KILO_BASE_URL` | `https://api.kilo.ai/api/openrouter` | Kilo OpenAI-compatible base |
| `KILO_MODELS` | `kilo-auto/free` | Comma-separated Kilo models |
| `GROQ_API_KEY` | — | Groq key |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | Groq OpenAI-compatible base |
| `GROQ_MODELS` | `openai/gpt-oss-120b` | Comma-separated Groq models |
| `GITHUB_MODELS_TOKEN` | — | GitHub Models token (falls back to `GITHUB_TOKEN`) |
| `GITHUB_MODELS_BASE_URL` | `https://models.github.ai/inference` | GitHub Models base |
| `GITHUB_MODELS_MODELS` | `openai/gpt-4o-mini` | Comma-separated GitHub Models models |
| `OPENAI_API_KEY` | — | Optional OpenAI key |
| `HF_ROUTER_API_KEY` | — | Optional HF Router key |
| `LLM_CONCURRENCY` | `4` | Maximum in-flight upstream calls |

GitHub Models returned a plain `OK` placeholder in December 2026, so keep it
after Kilo and verify it with a real completion before relying on it.

## Health check

`GET /api/v1/health` lists the configured chain. `GET /api/v1/health?check=1`
(with the proxy bearer key) sends a one-token completion to every configured
provider and returns each status, content type, and latency, which is the
quickest way to see whether a fallback key actually works.

## Deploy

```bash
npx vercel --prod --yes --token "$VERCEL_TOKEN"
```

The Vercel project is `exelyn-coarena-proxy`. Set the environment variables in
the Vercel dashboard or with `vercel env add`.
