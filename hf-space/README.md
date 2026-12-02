---
title: EXELYN Coder
emoji: 🧩
colorFrom: indigo
colorTo: gray
sdk: gradio
sdk_version: 5.49.1
app_file: app.py
pinned: false
license: mit
short_description: EXELYN canvas backend - Qwen coder plus agent server
---

# EXELYN Coder

One small Qwen2.5-Coder GGUF behind `/v1/chat/completions` on port 7860.
The model is chosen at boot from the RAM the container actually has, so the
same app runs on a 2 GB and a 16 GB Space without OOM.

## GitHub repository context

Canvas signs users in with Supabase and hands the GitHub OAuth provider token
from the redirect fragment to `POST /api/github/session` once. The proxy keeps
that token server-side, keyed by the Supabase user id, and exposes:

- `GET /api/github/session` — connection state (never the token)
- `POST /api/github/session` — store the provider token
- `DELETE /api/github/session` — forget it (called on sign-out)
- `GET /api/github/repos` — list or search the user's repositories
- `GET /api/github/repos/{owner}/{repo}/branches`
- `GET /api/github/repos/{owner}/{repo}/tree`
- `POST /api/github/workspaces` — clone a branch and return the checkout path
- `GET|PUT|DELETE /api/github/conversations/{id}` — per-conversation repo selection

Space secrets required: `SUPABASE_URL`, `SUPABASE_ANON_KEY` and a GitHub OAuth
provider configured in Supabase with the `repo` scope. Set
`EXELYN_GITHUB_STORE=/data/exelyn-github.json` when the Space has persistent
storage, otherwise the stored tokens are lost on every restart and users have
to reconnect GitHub.

## LLM fallback proxy

The agent server does not call Kilo directly. Its `default` LLM profile points
at `http://127.0.0.1:7860/llm-proxy/v1`, a loopback route in this app that:

- tries the requested model on its own gateway first (`LLM_MODEL`, default
  `openai/kilo-auto/free`), then widens to every configured gateway;
- supports multiple gateways in one chain: `kilo` (`KILO_API_KEY` or
  `LLM_API_KEY`), `openai` (`OPENAI_API_KEY`), `hf-router`
  (`HF_ROUTER_API_KEY` or `HF_TOKEN`), and `github-models`
  (`GITHUB_MODELS_TOKEN` or `GITHUB_TOKEN`). A gateway without a key is
  skipped, so the Space keeps working with only `LLM_API_KEY`;
- on a 403/404/408/409/425/429/5xx, a transport error, or no response within
  20 s, moves to the next model before sending a single token;
- cools a failing model for 90 s and a rate-limited or unreachable gateway for
  120 s (600 s after a 401) so later turns skip it;
- rate-limits each gateway to `LLM_PROVIDER_RPM` requests per minute (default
  60) and tries a gateway at its quota last;
- requires `Authorization: Bearer <LLM_API_KEY>` so the public Space URL cannot
  be used as an open LLM proxy.

Configure the chain with `KILO_MODELS`, `OPENAI_MODELS`, `HF_ROUTER_MODELS`, and
`GITHUB_MODELS_MODELS` (comma-separated). `GET /llm-proxy/health` lists every
configured gateway, its quota usage, and which models or gateways are cooling.
The fallbacks must support tool calling: `scaledown/toolcall:free` is
deliberately excluded because it can only answer with a tool call, never a
normal message.
