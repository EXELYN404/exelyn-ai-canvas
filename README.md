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
| Agent server | Hugging Face Space (`hf-space/`) | FastAPI + Gradio on port 7860; proxies HTTP and WebSocket to the agent server, CORS open for the Vercel origin. |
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

1. **Space** — push `hf-space/` to a Gradio Space (`app_port: 7860`), set
   `OPENHANDS_AGENT_SERVER_URL`, `EXELYN_ALLOWED_ORIGINS=https://<your-vercel-domain>`,
   the session key, and `SUPABASE_URL` / `SUPABASE_ANON_KEY` so the proxy can
   verify sessions and store each user's GitHub token. Point
   `EXELYN_GITHUB_STORE` at `/data/...` when the Space has persistent storage.
2. **Vercel** — import this repository; `vercel.json` already pins the install
   script (git dependencies over HTTPS), the build command and asset caching.
   Set `VITE_BACKEND_BASE_URL`, `VITE_SESSION_API_KEY`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`.
3. **Supabase** — run `supabase/migrations/0001_exelyn_workspace.sql`, then add
   the Vercel domain to *Authentication → URL Configuration* and enable the
   GitHub provider. Canvas requests the `repo` scope so it can list and clone
   private repositories; the provider token is handed to the Space once and
   never returned to the browser.

## Branding

- Palette and glass surfaces: `src/index.css` (`--exelyn-*` tokens, `.exelyn-glass`).
- Theme: `src/themes/color-theme/definitions/exelyn-obsidian.ts` (default theme).
- Logos: `src/assets/branding/openhands-logo*.svg`, `public/favicon.svg`,
  `public/site.webmanifest`.

## Credits

Built on [OpenHands](https://github.com/OpenHands/OpenHands) (MIT). Upstream
licence text is kept in `LICENSE`.
