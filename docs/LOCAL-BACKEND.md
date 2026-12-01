# Backend gratis tanpa kartu kredit

Canvas hanya butuh satu variabel: `VITE_BACKEND_BASE_URL` di project Vercel `exelyn-ai-canvas`.

## 1. PC sendiri + Cloudflare Tunnel (gratis penuh, tercepat)

Butuh PC menyala selama dipakai; performa penuh, tanpa kuota.

```powershell
# jendela 1 - Windows
powershell -ExecutionPolicy Bypass -File scripts\agent-server-local.ps1

# jendela 2 - URL publik gratis, tanpa akun
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://127.0.0.1:8000
```

Salin URL `https://xxxx.trycloudflare.com`, lalu set `VITE_BACKEND_BASE_URL` ke URL itu
(Vercel dashboard -> Settings -> Environment Variables) dan redeploy.

URL tunnel berubah tiap `cloudflared` dijalankan ulang, kecuali memakai named tunnel
(`cloudflared tunnel create exelyn`).

## 2. Render free (tanpa kartu, tidur saat idle)

- 512 MB RAM / 0.1 CPU, 750 jam-instance per bulan, tidur setelah 15 menit idle.
- Deploy sebagai Web Service (Docker) dari repo ini, health check `/health`.
- Catatan: permintaan pertama setelah idle menunggu sekitar 1 menit, dan `npm install`
  di dalam workspace bisa kehabisan RAM.

## 3. GitHub Codespaces (60 jam/bulan gratis)

Jalankan `scripts/agent-server-local.sh` di Codespace, lalu publikasikan port:
`gh codespace ports visibility 8000:public -c $CODESPACE_NAME`. Cocok untuk demo, bukan 24/7.

## Yang sudah diuji dan tidak bisa

| Opsi | Hasil |
| --- | --- |
| Space Gradio/Docker baru di HF (termasuk ZeroGPU) | `402 Payment Required`, akun `EXELYN404` tanpa PRO |
| Free tier Freestyle | timeout default 15 detik, tanpa VM persisten |
| WebContainers (StackBlitz) | hanya Node.js, tidak bisa menjalankan agent server Python |
| Koyeb | perlu kartu + hold $29 (sejak Februari 2026) |
| Oracle Cloud Always Free | perlu kartu kredit |
| Cloudflare Workers | bukan proses panjang; tidak bisa Python + Docker |
