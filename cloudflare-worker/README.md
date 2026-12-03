# EXELYN control plane (Cloudflare Worker)

Stable public origin for the Canvas SPA. The Worker owns one E2B sandbox built
from the `exelyn-agent` template and proxies HTTP and WebSocket traffic to it,
so the frontend never points at a temporary tunnel URL.

Routes:

| Path | Purpose |
| --- | --- |
| `/health` | public liveness + sandbox id |
| `/server_info` | public agent-server info (proxied) |
| `/api/*` | proxied to the agent server |
| `/sockets/*` | WebSocket relay; the first frame authenticates |
| `/e2b/status`, `/e2b/sandbox`, `/e2b/logs` | sandbox lifecycle |
| `/preview/expose`, `/preview/status`, `/preview/stop` | preview URLs |

Authentication: `Authorization: Bearer <CONTROL_API_KEY>`,
`X-Session-API-Key: <CONTROL_API_KEY>`, or `?session_api_key=<CONTROL_API_KEY>`.
Browsers cannot set headers on a WebSocket upgrade, so `/sockets/*` accepts the
upgrade and only connects upstream after the first frame:

```json
{"type": "auth", "session_api_key": "<CONTROL_API_KEY>"}
```

The Worker replaces that key with `AGENT_KEY` before forwarding.

## Local development

```bash
npm init -y
npm i -D wrangler
npx wrangler dev --local --port 8788
```

`.dev.vars` holds `E2B_API_KEY`, `CONTROL_API_KEY`, `AGENT_KEY` (gitignored).

## Deploy

The token must have **Workers Scripts:Edit** for the target account.

```bash
cp .env.deploy.example .env.deploy   # fill in the values
python3 deploy.py
```

`deploy.py` uploads the script with secret bindings, enables the
`*.workers.dev` route, and prints the public URL. Leave `E2B_API_KEY`,
`CONTROL_API_KEY`, or `AGENT_KEY` empty when the machine does not have them:
the upload then sets `keep_bindings: ["secret_text"]` so the values already on
the deployed Worker survive.

## Vercel

Set these on the `exelyn-ai-cloud` project (Production and Preview), then
redeploy:

- `VITE_BACKEND_BASE_URL=https://exelyn-control.<subdomain>.workers.dev`
- `VITE_SESSION_API_KEY=<CONTROL_API_KEY>`
