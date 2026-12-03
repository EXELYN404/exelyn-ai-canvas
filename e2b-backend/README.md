# EXELYN E2B backend

Temporary replacement for the Hugging Face Space backend. This FastAPI service
owns one E2B sandbox, starts the OpenHands agent server inside it, and proxies
the Canvas HTTP/WebSocket protocol to the sandbox.

## Why a control plane?

The Canvas is a static Vercel SPA. It needs one stable origin for `/api/*` and
`/sockets/*`; an E2B sandbox is created per session and its host changes. This
service provides that stable origin and keeps the E2B API key server-side.

## Setup

```bash
cd e2b-backend
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
```

Put the E2B key in the repository root `.env` (never commit it):

```dotenv
E2B_API_KEY="e2b_..."
```

E2B Cloud keys must use the `e2b_` prefix. A UUID-only key is rejected before
the request reaches E2B.

## Run

```bash
cd e2b-backend
uvicorn app:app --host 0.0.0.0 --port 8787
```

Point the frontend at it:

```dotenv
VITE_BACKEND_BASE_URL="http://127.0.0.1:8787"
VITE_BACKEND_HOST="127.0.0.1:8787"
VITE_SESSION_API_KEY=""   # equal E2B_CONTROL_API_KEY when set
```

The first request creates the sandbox and starts the agent server. Startup
installs `uv`, Python 3.12, and `openhands-agent-server==1.63.1` inside the
sandbox, so `/server_info` can take a few minutes to answer. The boot is
reported by `GET /health` and `GET /e2b/logs`.

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | E2B configuration and boot state; never creates a sandbox. |
| `GET|POST /e2b/sandbox` | Create or reconnect the sandbox and wait for `/server_info`. |
| `DELETE /e2b/sandbox` | Kill the sandbox and clear the persisted id. |
| `GET /e2b/status` | Sandbox id, agent URL, preview URL, readiness. |
| `GET /e2b/logs` | Tail the agent-server boot log. |
| `POST /preview/expose` | `{"port":3000}` → public `sandbox.get_host(port)` URL. |
| `/api/*`, `/server_info`, `/sockets/*` | Proxied to the E2B agent server. |

The agent-server URL is `https://<sandbox.get_host(8000)>`. The preview URL is
`https://<sandbox.get_host(3000)>/`; the dev server must bind `0.0.0.0`, not
`127.0.0.1`, so the E2B proxy can reach it.

## Idle lifecycle

The control plane keeps one sandbox warm, so an abandoned tab would keep
billing it. `E2B_SESSION_TTL_SECONDS` (default `900`) closes the sandbox after
15 minutes without an API call or preview request. `E2B_IDLE_CHECK_SECONDS`
(default `30`) controls how often the monitor checks. `GET /e2b/status` returns
`session_ttl_seconds`, `expires_at`, and `expires_in_seconds` so the UI can show
the remaining time. Set the TTL to `0` to disable auto-close.

## Deployment

Deploy this directory to a host that supports long-lived HTTP and WebSocket
connections (Render, Fly.io, Railway, a VPS). Vercel serverless functions are
not suitable because the Canvas conversation socket is a WebSocket.

### Render blueprint

`render.yaml` at the repository root creates a free Docker web service:

1. Create a Render Blueprint from this repository.
2. Set `E2B_API_KEY` to the `e2b_...` key.
3. Set `E2B_CONTROL_API_KEY` to a new random secret.
4. After the service is live, set the Vercel frontend variables:
   `VITE_BACKEND_BASE_URL=https://<service>.onrender.com` and
   `VITE_SESSION_API_KEY=<same E2B_CONTROL_API_KEY>`, then redeploy Vercel.

Render free services sleep after inactivity, so the first request after a sleep
can take a few seconds to wake the control plane. The E2B sandbox TTL still
closes the paid sandbox independently.

## Legacy Hugging Face backend

`hf-space/` is left intact. To switch back, restore the commented HF values in
`.env.sample` / the deployment environment. The E2B control plane is independent
of the Gradio Space.
