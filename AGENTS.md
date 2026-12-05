import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

# Microsoft 365 integration (EXELYN AI)

- Skills live under `skills/microsoft-365/` (xlsx, docx, msgraph-sdk).
- Server-side modules: `lib/m365/auth.ts`, `lib/m365/graph-client.ts`, `lib/m365/skills-loader.ts`, `lib/m365/tool-schemas.ts`.
- OAuth callback: `app/auth/callback/route.ts`; execute endpoint: `app/api/m365/execute/route.ts`.
- Migration: `supabase/migrations/20261205_m365_integration.sql`.
- **Security:** Microsoft Graph tokens are server-side only. Never send access/refresh tokens to the client-side Sandpack. UI uses `src/components/M365LinkButton.tsx`.

## EXELYN AI deployment (this fork)

The canvas at https://exelyn-ai-cloud.vercel.app talks to the agent server in
the HF Space `EXELYN404/exelyn-llm` (https://exelyn404-exelyn-llm.hf.space),
which runs Gradio plus a hand-rolled proxy in the Space's `app.py`.

- **Control plane:** `cloudflare-worker/` (deployed with `deploy.py`) is the
  active backend. It owns the sandboxed agent server and proxies `/api/*`,
  `/server_info`, `/sockets/*`, `/preview/*` and the `/api/github/*` routes to
  it. Set `VITE_BACKEND_BASE_URL` to that Worker origin and
  `VITE_SESSION_API_KEY` to its `CONTROL_API_KEY`. The retired FastAPI
  `e2b-backend/` control plane and its `render.yaml` service were removed; the
  HF Space below is kept as the rollback path.
- **Execution environment:** the product default is Sandpack Local
  (`sandbox-mode-store.ts`, `DEFAULT_SANDBOX_MODE = "sandpack"`), rendered by
  `sandpack-preview-panel.tsx`. The retired `e2b` mode is no longer selectable;
  a stored `e2b` choice migrates to Sandpack.

- `app.py` proxies `/api/*` forward and hosts `/sockets/*` by mounting a
  Starlette sub-app. The websocket endpoint **must** be annotated
  `websocket: WebSocket`; without the annotation FastAPI never injects the
  socket and the handshake dies with a plain-text 403 before `accept()`.
- The Space disk is ephemeral, so every boot re-applies the LLM settings with
  `PATCH /api/settings` and then **re-creates the profile** with
  `POST /api/profiles/default` body `{"llm": {...}}`, followed by
  `POST /api/profiles/default/activate`. With `OH_SECRET_KEY` set the key is
  stored encrypted and the settings no longer derive a profile on their own.
- The Kilo key lives only in Space secrets (`LLM_API_KEY`). The browser gets
  `**********` from `/api/settings` and only an encrypted blob from the
  profile endpoint; keep it that way.
- `src/extensions/exelyn/branding.ts` brands the product name and the seeded
  `default` profile as `EXELYN AI`. Model ids are shown as-is (for example
  `openai/kilo-auto/free`), so the picker can distinguish routes and a user can
  switch to their own provider without keeping the Kilo base URL.
  `src/entry.client.tsx` marks onboarding complete so the setup flow only
  exists in Settings.
- Vercel rejects a production deploy whose git commit author is not a team
  member. Commit as `EXELYN404 <gegenasrul@gmail.com>`: `openhands@all-hands.dev`
  is rejected as having no permission, and `exelynbooks@gmail.com` as having no
  Git account.
