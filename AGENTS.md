# Repository Notes

## General

- This repository is the OpenHands Agent Canvas React/TypeScript frontend.

## Commit messages
- The persistent shell can garble long multi-line `commit -m` bodies. Use `git commit -F <file>` with a written temp file instead of `-m` for any non-trivial message.

## Microsoft 365 integration (EXELYN AI)

- Skills live under `skills/microsoft-365/` (xlsx, docx, msgraph-sdk).
- Server-side modules: `lib/m365/auth.ts`, `lib/m365/graph-client.ts`, `lib/m365/skills-loader.ts`, `lib/m365/tool-schemas.ts`.
- OAuth callback: `app/auth/callback/route.ts`; execute endpoint: `app/api/m365/execute/route.ts`.
- Migration: `supabase/migrations/20261205_m365_integration.sql`.
- **Security:** Microsoft Graph tokens are server-side only. Never send access/refresh tokens to the client-side Sandpack. UI uses `src/components/M365LinkButton.tsx`.

## EXELYN AI deployment (this fork)

The canvas at https://exelyn-ai-cloud.vercel.app talks to the agent server in the HF Space `EXELYN404/exelyn-llm`.

- Vercel rejects a production deploy whose git commit author is not a team member. Commit as `EXELYN404 <gegenasrul@gmail.com>`.
- Session persistence: refresh failures no longer sign out; sessions persist across redeploy and navigation.
