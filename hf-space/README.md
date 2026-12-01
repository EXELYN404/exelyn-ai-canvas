---
title: EXELYN AI Space
emoji: 🐈
colorFrom: gray
colorTo: green
sdk: gradio
sdk_version: 5.49.1
app_port: 7860
pinned: false
---

# EXELYN AI — Space runtime

FastAPI + Gradio wrapper that fronts the agent server for the Vercel-hosted
canvas. Port 7860, no Docker daemon required: the agent server runs as a local
process (`uvx openhands-agent-server` or the SDK's `agent-server` entrypoint) and
this app proxies HTTP and WebSocket traffic to it.

## Environment

| Variable | Purpose |
| --- | --- |
| `OPENHANDS_AGENT_SERVER_URL` | Where the agent server listens (default `http://127.0.0.1:8000`). |
| `EXELYN_ALLOWED_ORIGINS` | Comma-separated browser origins, e.g. `https://exelyn-ai.vercel.app`. `*` allows all. |
| `SESSION_API_KEY` / `OH_SESSION_API_KEYS_0` | Shared secret the canvas sends as `VITE_SESSION_API_KEY`. |

## Start

```bash
uvx --from openhands-agent-server agent-server --port 8000 &   # backend
python app.py                                                  # proxy + UI on 7860
```
