# EXELYN AI — Telegram bot

Bot Telegram tanpa dependensi yang meneruskan pesan ke EXELYN AI Agent Canvas
dan mengirim balasan akhirnya kembali ke chat. Cocok untuk dipakai seperti
"Hermes agent": satu chat Telegram = satu percakapan agen yang punya memori.

## Cara kerja

```
Telegram  ──long polling──▶  telegram-bot/bot.mjs
                                   │  POST /api/conversations
                                   │  POST /api/conversations/{id}/events
                                   │  GET  /api/conversations/{id}
                                   ▼
                         EXELYN control plane (Cloudflare Worker)
                                   │
                                   ▼
                         agent-server + sandbox (E2B)
```

- Setiap chat Telegram mendapat satu percakapan agent-server.
- Percakapan diberi tag `telegramchat=<chat id>`, jadi bot bisa menemukannya
  lagi setelah restart tanpa database.
- Bot memakai long polling, jadi tidak perlu URL publik atau webhook.
- Perintah: `/start`, `/new`, `/status`, `/stop`, `/id`, `/help`.

## 1. Buat bot

1. Buka [@BotFather](https://t.me/BotFather) di Telegram.
2. Kirim `/newbot`, ikuti instruksinya, simpan token.
3. (Opsional) `/setcommands` lalu tempel:

```
start - Mulai dan tampilkan bantuan
new - Percakapan baru
status - Cek status tugas terakhir
stop - Hentikan tugas
help - Bantuan
```

## 2. Jalankan

```bash
cp telegram-bot/.env.example telegram-bot/.env
# isi TELEGRAM_BOT_TOKEN, EXELYN_BACKEND_URL, EXELYN_SESSION_API_KEY
node telegram-bot/bot.mjs
```

Butuh Node.js 20 atau lebih baru. Tidak ada `npm install`.

Bot menolak semua chat secara default. Untuk mengizinkan satu atau beberapa
orang:

1. Jalankan bot, kirim `/id` ke bot (perintah ini tetap dijawab walau chat
   belum diizinkan).
2. Salin chat id ke `TELEGRAM_ALLOWED_CHAT_IDS` (pisahkan dengan koma untuk
   beberapa orang), lalu restart.

## 3. Jalankan 24/7

Bot ini proses biasa, jadi bisa jalan di VPS, Render, Railway, Fly.io, atau
Docker. Contoh systemd:

```ini
[Unit]
Description=EXELYN Telegram bot
After=network-online.target

[Service]
WorkingDirectory=/opt/exelyn
EnvironmentFile=/opt/exelyn/telegram-bot/.env
ExecStart=/usr/bin/node /opt/exelyn/telegram-bot/bot.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## Alternatif: webhook di Cloudflare Worker

Kalau tidak mau menjalankan proses terpisah, control plane Worker sudah punya
route `POST /api/telegram/webhook`. Route ini memakai `waitUntil` sehingga
hanya menunggu sekitar 20 detik; kalau tugas belum selesai, pengguna diminta
mengetik `/status` nanti. Cocok untuk balasan cepat, bukan tugas panjang.

Set secret Worker:

```bash
TELEGRAM_BOT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...          # string acak, dipakai Telegram
TELEGRAM_ALLOWED_CHAT_IDS=...
TELEGRAM_WORKING_DIR=/workspace/project
TELEGRAM_TURN_TIMEOUT_MS=20000
```

Lalu daftarkan webhook:

```bash
node telegram-bot/set-webhook.mjs https://exelyn-control.exelynbooks.workers.dev
```

Untuk menghapus webhook: `node telegram-bot/set-webhook.mjs --delete`.

## Keamanan

- Bot bisa menjalankan kode di sandbox. Selalu isi
  `TELEGRAM_ALLOWED_CHAT_IDS` kalau bot bisa ditemukan publik.
- Jangan bagikan `TELEGRAM_BOT_TOKEN` atau `EXELYN_SESSION_API_KEY`.
- `EXELYN_SESSION_API_KEY` adalah kunci kontrol plane; siapa pun yang punya
  kunci ini bisa memakai sandbox Anda.
- Di Telegram, bot hanya mengirim teks. File dan gambar belum didukung.
