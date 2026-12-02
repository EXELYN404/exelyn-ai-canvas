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

- tries the primary free model first (`LLM_MODEL`, default
  `openai/kilo-auto/free`);
- on a 403/404/408/409/425/429/5xx, a transport error, or no response within
  20 s, moves to the next model in `LLM_FALLBACK_MODELS` (default
  `baidu/ernie-5.5-flash-preview:free`, `nvidia/nemotron-3.5-lightning:free`,
  `openrouter/free`) before sending a single token;
- cools a failing model for 90 s so later turns skip it, and retries the
  primary once the cooldown expires;
- requires `Authorization: Bearer <LLM_API_KEY>` so the public Space URL cannot
  be used as an open LLM proxy.

`GET /llm-proxy/health` lists the chain and which models are cooling. The
fallbacks must support tool calling: `scaledown/toolcall:free` is deliberately
excluded because it can only answer with a tool call, never a normal message.
