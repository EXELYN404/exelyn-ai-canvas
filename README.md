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
| Agent backend | Cloudflare Worker (`cloudflare-worker/`) | Control plane that owns the sandboxed agent server and proxies `/api/*`, `/server_info`, `/sockets/*` and `/preview/*` to it. Deployed with `cloudflare-worker/deploy.py`. |
| Execution environment | Sandpack (`@codesandbox/sandpack-react`) | Browser-side default: generated files run in the Sandpack preview, no cloud sandbox needed. Settings → Application picks between Sandpack Local and the server dev-server preview. |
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

1. **Control plane** — `cd cloudflare-worker && python3 deploy.py` (needs
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the agent keys are kept on
   redeploy), then verify `GET /health` on the printed `*.workers.dev` origin.
2. **Vercel** — import this repository; `vercel.json` already pins the install
   script (git dependencies over HTTPS), the build command and asset caching.
   Set `VITE_BACKEND_BASE_URL` to the control-plane URL,
   `VITE_SESSION_API_KEY` to the control `CONTROL_API_KEY`, `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`.
3. **Supabase** — run `supabase/migrations/0001_exelyn_workspace.sql`, then add
   the Vercel domain to *Authentication → URL Configuration* and enable the
   GitHub provider. Canvas requests the `repo` scope so it can list and clone
   private repositories; the provider token is handed to the backend once and
   never returned to the browser.

The legacy Hugging Face deployment is documented in `hf-space/README.md` and
can be restored by pointing `VITE_BACKEND_BASE_URL` back at the Space.

## Android + Telegram

- **Android (RAM 2 GB)** — unduh
  <https://exelyn-ai-cloud.vercel.app/exelyn-lite.apk> (±41 KB, Android 8.0+)
  atau pasang `android/dist/exelyn-lite.apk`. APK ini adalah shell WebView tipis
  yang membuka `/lite.html`, halaman chat vanilla JS tanpa
  React/Monaco/Sandpack. Setelah dipasang, isi URL backend dan session key di
  **Pengaturan**; kunci tidak dibundel ke APK.
- **Telegram** — fungsi `api/telegram/webhook.ts` di Vercel (paling cepat,
  tanpa server tambahan), route `POST /api/telegram/webhook` di control-plane
  Worker, atau `node telegram-bot/bot.mjs` (long polling).

Panduan lengkap, konfigurasi, dan troubleshooting: [`docs/mobile-and-telegram.md`](docs/mobile-and-telegram.md).

## Branding

- Palette and glass surfaces: `src/index.css` (`--exelyn-*` tokens, `.exelyn-glass`).
- Theme: `src/themes/color-theme/definitions/exelyn-obsidian.ts` (default theme).
- Logos: `src/assets/branding/openhands-logo*.svg`, `public/favicon.svg`,
  `public/site.webmanifest`.

## Credits

Built on [OpenHands](https://github.com/OpenHands/OpenHands) (MIT). Upstream
licence text is kept in `LICENSE`.
