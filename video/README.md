# EXELYN AI — 9:16 product demo

Remotion composition for the EXELYN AI launch video.

- **Format:** 1080 × 1920 (9:16), 60 fps, 54 s / 3240 frames
- **Theme:** #08080a, glassmorphism, violet/blue ambient glow
- **Audio:** `public/lo-fi.mp3` (54.02 s) with a 2 s fade-out; original SFX in `public/sfx/`

## Run

```bash
cd video
npm install
npm run start          # Remotion Studio
npm run render         # full 1080x1920 60fps render
npm run render:preview # half-scale preview
```

If Chromium is already installed, skip Remotion's browser download:

```bash
npx remotion render ExelynDemo out/exelyn-ai-demo.mp4 \
  --browser-executable=/usr/bin/chromium
```

The full render is CPU-heavy. Use `--concurrency` (for example `--concurrency=4`)
and a machine with enough RAM. A 1 s test render is available with:

```bash
npx remotion render ExelynDemo out/test.mp4 --frames=0-59 --scale=0.5
```

## Timeline

| Time | Frames | Scene |
| --- | --- | --- |
| 0–5 s | 0–300 | Intro: logo, light sweep, EXELYN AI |
| 5–10 s | 300–600 | MacBook Pro reveal, app UI |
| 10–19 s | 600–1140 | Cursor, “halo”, streaming reply |
| 19–28 s | 1140–1680 | Website prompt typed and sent |
| 28–40 s | 1680–2400 | Tool calls, camera pan, code editor, terminal |
| 40–49 s | 2400–2940 | Preview expands, landing page scroll |
| 49–54 s | 2940–3240 | Outro: logo, URL badge, CTA |

## Structure

- `src/ExelynDemo.tsx` — composition root, music mix, SFX cues
- `src/components/MacBookScene.tsx` — camera rig and 3D entrance
- `src/components/AppWindow.tsx` — sidebar, chat, right panel
- `src/components/ChatPanel.tsx` — messages, tool calls, composer
- `src/components/RightPanel.tsx` — Files / Code / Terminal / Preview tabs
- `src/components/LandingPreview.tsx` — generated SaaS landing page
- `src/components/Outro.tsx` — end card

The SFX WAVs were generated from scratch with a small Python script; no
third-party sound assets are used. `public/lo-fi.mp3` is the supplied track.
