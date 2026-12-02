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
