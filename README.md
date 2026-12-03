# EXELYN AI — Workspace Canvas

EXELYN AI's workspace, built on the OpenHands Agent Canvas and rebranded end to
end. The upstream agent engine is untouched: this repository is the canvas UI,
the deployment glue, and the EXELYN identity (obsidian liquid glass, emerald and
cyan accents, Newsreader editorial type).

> Experiment repository. It shares no code or configuration with the production
> EXELYN AI app.

## Stack

| Layer | Where | What |
| --- | --- | --- |
| Canvas UI | Vercel (`npm run build`) | React Router 8 SPA, static output, talks to the backend over `VITE_BACKEND_BASE_URL`. |
| Agent backend | E2B (`e2b-backend/`) | FastAPI control plane; creates one E2B sandbox, runs the agent server inside it, and proxies HTTP/WebSocket to `sandbox.get_host(8000)`. |
| Legacy backend | Hugging Face Space (`hf-space/`) | Kept for rollback; not the active backend. |
| Auth + history | Supabase | GitHub OAuth via `/auth/v1/authorize`, per-user rows in `exelyn_conversations` / `exelyn_settings` guarded by RLS. |

## Local development

```bash
npm install
cp .env.sample .env
npm run dev            # spawns an isolated local agent server via uvx
npm run dev:frontend   # UI only, pointing at VITE_BACKEND_BASE_URL
npm run typecheck      # react-router typegen + tsc
npm run lint
npm test               # vitest
```

## Deploy

1. **E2B backend** — deploy `e2b-backend/` to a host that supports WebSocket
   connections (Render, Fly.io, Railway, or a VPS), set `E2B_API_KEY` (an
   `e2b_...` key), `E2B_CONTROL_API_KEY`, and `EXELYN_ALLOWED_ORIGINS`, then
   verify `GET /server_info` through the control plane.
2. **Vercel** — import this repository; `vercel.json` already pins the install
   script (git dependencies over HTTPS), the build command and asset caching.
   Set `VITE_BACKEND_BASE_URL` to the E2B control-plane URL,
   `VITE_SESSION_API_KEY` to `E2B_CONTROL_API_KEY`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`.
3. **Supabase** — run `supabase/migrations/0001_exelyn_workspace.sql`, then add
   the Vercel domain to *Authentication → URL Configuration* and enable the
   GitHub provider. Canvas requests the `repo` scope so it can list and clone
   private repositories; the provider token is handed to the backend once and
   never returned to the browser.

The legacy Hugging Face deployment is documented in `hf-space/README.md` and
can be restored by pointing `VITE_BACKEND_BASE_URL` back at the Space.

## Branding

- Palette and glass surfaces: `src/index.css` (`--exelyn-*` tokens, `.exelyn-glass`).
- Theme: `src/themes/color-theme/definitions/exelyn-obsidian.ts` (default theme).
- Logos: `src/assets/branding/openhands-logo*.svg`, `public/favicon.svg`,
  `public/site.webmanifest`.

## Credits

Built on [OpenHands](https://github.com/OpenHands/OpenHands) (MIT). Upstream
licence text is kept in `LICENSE`.
