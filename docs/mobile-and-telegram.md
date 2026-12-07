# Android + Telegram

Dokumen ini menjelaskan tiga bagian yang membuat EXELYN AI bisa dipakai di
Android RAM 2 GB dan terhubung ke Telegram:

1. **Lite client** — halaman chat tanpa React/Monaco/Sandpack.
2. **APK Android** — shell WebView ±41 KB.
3. **Telegram bot** — satu chat Telegram = satu percakapan agen.

Semua bagian memakai kontrak agent-server yang sama dengan Canvas penuh, jadi
tidak ada backend baru dan tidak ada data yang diduplikasi.

```
┌──────────────┐     ┌──────────────────┐
│ APK Android  │────▶│ /lite.html       │
│ (WebView)    │     │ vanilla JS chat  │
└──────────────┘     └────────┬─────────┘
                              │ REST
┌──────────────┐              ▼
│ Telegram bot │────▶ ┌────────────────────────┐
└──────────────┘      │ Cloudflare Worker      │
                      │ exelyn-control         │
                      └───────────┬────────────┘
                                  │
                                  ▼
                      ┌────────────────────────┐
                      │ agent-server + sandbox │
                      └────────────────────────┘
```

---

## 1. Lite client

URL produksi: `https://exelyn-ai-cloud.vercel.app/lite.html`

File sumber:

| File | Isi |
| --- | --- |
| `public/lite.html` | Markup, header, composer, drawer riwayat, sheet pengaturan. |
| `public/lite.css` | Tema gelap EXELYN, aman untuk layar kecil dan notch. |
| `public/lite.js` | API client, polling, render markdown ringan. |
| `public/lite.webmanifest` | Manifest PWA (bisa di-install dari Chrome). |

Yang **tidak** dimuat di Lite: React, Monaco, Mermaid, Sandpack, xterm,
PostHog, syntax highlighter, dan bundle i18n penuh. Halaman ini hanya beberapa
puluhan KB, sehingga WebView tidak perlu menyiapkan runtime besar.

### Konfigurasi

Lite client mencari konfigurasi dengan urutan:

1. Query string `?backend=...&key=...&dir=...` (dipakai APK).
2. `localStorage` (`exelyn-lite-backend`, `exelyn-lite-key`,
   `exelyn-lite-dir`).
3. Entri backend Canvas di `localStorage` (`openhands-backends` +
   `openhands-active-backend`), kalau halaman dibuka dari origin yang sama.

Kalau belum ada konfigurasi, sheet **Pengaturan** terbuka otomatis. Isi:

- **URL backend** — contoh `https://exelyn-control.exelynbooks.workers.dev`.
- **Session API key** — nilai `CONTROL_API_KEY` Worker.
- **Folder kerja** — default `/workspace/project`.

Tombol **Tes koneksi** memanggil `GET /server_info` (route publik) sehingga
tidak membocorkan key.

### Alur chat

1. `GET /api/agent-profiles` → ambil profil `default` (dibuat otomatis kalau
   belum ada).
2. `POST /api/conversations` → percakapan baru di workspace.
3. `POST /api/conversations/{id}/events` body
   `{role:"user", content:[{type:"text",text}], run:true}`.
4. Poll `GET /api/conversations/{id}` setiap 2,5 detik sampai status
   `finished`/`error`/`stuck`/`stopped`.
5. `GET /api/conversations/{id}/agent_final_response` → balasan akhir.

Selama berjalan, Lite juga membaca `events/search` untuk menampilkan pesan
asisten terakhir dan nama tool yang sedang dipakai.

---

## 2. APK Android

APK siap pasang ada di:

- Unduhan langsung:
  <https://exelyn-ai-cloud.vercel.app/exelyn-lite.apk>
- Sumber build: `android/dist/exelyn-lite.apk`

Ukuran ±41 KB. Tidak memakai AndroidX, tidak membundel Chromium, dan tidak
meminta izin selain Internet. Minimal Android 8.0 (API 26) dengan WebView
Chrome 58+; Android 7 masih bisa memasang kalau WebView-nya sudah diperbarui,
tetapi tidak dijamin.

### Pasang

1. Buka <https://exelyn-ai-cloud.vercel.app/exelyn-lite.apk> di HP, atau salin
   `exelyn-lite.apk` ke HP.
2. Buka file → izinkan **Install unknown apps** untuk aplikasi file manager.
3. Install dan buka **EXELYN AI**.

APK yang disertakan ditandatangani dengan debug keystore
(`android/debug.keystore`, tidak di-commit). Untuk distribusi publik, ganti
dengan keystore rilis sebelum build.

APK ini memuat `https://exelyn-ai-cloud.vercel.app/lite.html` dengan konfigurasi
dari `android/assets/config.json`:

```json
{
  "liteUrl": "https://exelyn-ai-cloud.vercel.app/lite.html",
  "backendUrl": "https://exelyn-control.exelynbooks.workers.dev",
  "sessionKey": "",
  "workingDir": "/workspace/project",
  "blockHeavyResources": true
}
```

`sessionKey` sengaja kosong. Isi lewat **Pengaturan** di aplikasi supaya kunci
tidak ikut ter-commit. Kalau ingin APK langsung terhubung, isi `sessionKey` di
`config.json` **sebelum build** dan jangan commit file itu.

### Kenapa ringan di RAM 2 GB

- Satu activity, satu WebView, tanpa library gambar/animasi.
- `largeHeap="false"` — aplikasi tidak meminta heap besar.
- `blockHeavyResources: true` memblokir gambar, font web, audio, dan video yang
  tidak dipakai Lite, sehingga WebView tidak menyimpan bitmap besar.
- `onTrimMemory`/`onLowMemory` memanggil `WebView.freeMemory()`.
- Halaman Lite sendiri tidak memuat framework UI besar.

Perkiraan pemakaian: WebView Android modern ±70–140 MB, jauh di bawah Canvas
penuh yang memuat Monaco/Sandpack.

### Build ulang

Butuh JDK 17 dan Android SDK (`platforms;android-34`,
`build-tools;34.0.0`).

```bash
export JAVA_HOME=/path/to/jdk-17
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash android/build.sh
# hasil: android/dist/exelyn-lite.apk
```

Script memakai `aapt2`, `javac`, `d8`, `zipalign`, dan `apksigner` langsung —
tanpa Gradle, jadi build cepat dan tidak mengunduh dependensi.

### Ganti mode penuh

Kalau ingin APK menampilkan Canvas lengkap, ubah `liteUrl` di
`android/assets/config.json` menjadi `https://exelyn-ai-cloud.vercel.app/` dan
set `blockHeavyResources` ke `false`. Ukuran APK tetap sama; yang berubah hanya
halaman yang dimuat. Untuk RAM 2 GB, mode Lite tetap disarankan.

---

## 3. Telegram bot

Ada tiga cara menjalankan bot:

| Cara | Kapan dipakai | Batas waktu satu tugas |
| --- | --- | --- |
| `POST /api/telegram/webhook` di Vercel | Paling cepat; tidak perlu server atau deploy Worker. | ±20 detik, lalu pengguna memakai `/status`. |
| `POST /api/telegram/webhook` di Worker | Kalau Worker di-deploy ulang dan ingin satu origin. | ±20 detik, lalu `/status`. |
| `telegram-bot/bot.mjs` (long polling) | Bisa jalan 24/7 di VPS/Render/Fly/Docker. | 15 menit (bisa diatur). |

Ketiganya memakai modul yang sama: `cloudflare-worker/telegram-core.mjs`.

### Membuat bot

1. Buka [@BotFather](https://t.me/BotFather).
2. `/newbot` → simpan token.
3. Jalankan bot, kirim `/id` untuk mendapatkan chat id. Bot menolak semua chat
   lain sampai id itu diizinkan.
4. Isi `TELEGRAM_ALLOWED_CHAT_IDS` (pisahkan dengan koma untuk beberapa orang),
   lalu restart bot.

### Menjalankan bot long polling

```bash
cp telegram-bot/.env.example telegram-bot/.env
# isi TELEGRAM_BOT_TOKEN, EXELYN_BACKEND_URL, EXELYN_SESSION_API_KEY
node telegram-bot/bot.mjs
```

Tidak perlu `npm install`; Node 20+ sudah punya `fetch`.

Perintah yang tersedia:

| Perintah | Fungsi |
| --- | --- |
| `/start` | Sapaan + daftar perintah. |
| `/new` | Percakapan baru untuk chat ini. |
| `/status` | Status tugas terakhir; kalau selesai, kirim hasilnya. |
| `/stop` | Hentikan tugas yang berjalan. |
| `/id` | Tampilkan chat id. |
| `/help` | Bantuan. |

Setiap percakapan diberi tag `telegramchat=<chat id>` di agent-server. Kalau
proses bot restart, mapping bisa ditemukan lagi dari tag tersebut (ditambah
cache `telegram-bot/.state.json`).

### Menjalankan bot lewat Vercel (paling cepat)

Fungsi `api/telegram/webhook.ts` memakai ulang bridge Worker, jadi tidak perlu
menjalankan server sendiri dan tidak perlu men-deploy ulang Worker.

1. Buat secret acak: `openssl rand -hex 32`.
2. Tambah environment variable di project Vercel `exelyn-ai-cloud`:
   - `TELEGRAM_BOT_TOKEN` — token dari @BotFather.
   - `TELEGRAM_WEBHOOK_SECRET` — hasil langkah 1.
   - `TELEGRAM_ALLOWED_CHAT_IDS` — kosongkan dulu.
   Fungsi ini membaca `VITE_BACKEND_BASE_URL` dan `VITE_SESSION_API_KEY` yang
   sudah dipakai frontend. Kalau keduanya tidak ada, tambahkan
   `EXELYN_BACKEND_URL` dan `EXELYN_SESSION_API_KEY`.
3. Deploy ulang: `npx vercel --prod` (project ini tidak terhubung ke Git, jadi
   push ke GitHub tidak otomatis deploy).
4. Daftarkan webhook:

```bash
node telegram-bot/set-webhook.mjs https://exelyn-ai-cloud.vercel.app
```

5. Kirim `/id` ke bot, salin chat id ke `TELEGRAM_ALLOWED_CHAT_IDS`, lalu
   deploy ulang. Setelah itu kirim pesan biasa.

Fungsi Vercel diberi `maxDuration: 60` detik. Bridge tetap memakai batas turn
20 detik; kalau tugas lebih lama, bot membalas "masih berjalan" dan pengguna
memakai `/status`.

### Menjalankan bot sebagai webhook Worker

1. Isi secret Worker (lihat `cloudflare-worker/.env.deploy.example`):
   `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`,
   `TELEGRAM_ALLOWED_CHAT_IDS`.
2. Deploy Worker: `cd cloudflare-worker && python3 deploy.py`.
3. Daftarkan webhook:

```bash
node telegram-bot/set-webhook.mjs https://exelyn-control.exelynbooks.workers.dev
```

Hapus webhook:

```bash
node telegram-bot/set-webhook.mjs --delete
```

Route webhook diautentikasi dengan header
`X-Telegram-Bot-Api-Secret-Token`, bukan dengan `CONTROL_API_KEY`, karena
Telegram tidak bisa mengirim key kontrol.

### Batasan

- Bot hanya memproses teks (termasuk caption). Gambar, voice note, dan dokumen
  belum diteruskan ke agen.
- Balasan panjang dipecah otomatis di bawah 4096 karakter dan fence kode
  ditutup/dibuka ulang per pesan.
- Bot memakai profil agen `default`. Ganti dengan
  `TELEGRAM_AGENT_PROFILE=<nama profil>` kalau sudah menyimpan profil lain.

---

## Keamanan

- `CONTROL_API_KEY`/`EXELYN_SESSION_API_KEY` memberi akses penuh ke sandbox.
  Jangan taruh di repo, screenshot, atau pesan Telegram.
- Isi `TELEGRAM_ALLOWED_CHAT_IDS` kalau bot bisa ditemukan publik.
- APK memakai HTTPS saja (`usesCleartextTraffic="false"`).
- Session key di Lite disimpan di `localStorage` WebView, yang privat untuk
  aplikasi. Menghapus data aplikasi akan menghapusnya.

## Troubleshooting

| Gejala | Penyebab umum |
| --- | --- |
| Lite menampilkan "Backend tidak merespons" | URL Worker salah, Worker sedang dingin, atau `ALLOWED_ORIGINS` tidak memuat origin Lite. |
| `401 unauthorized` | `CONTROL_API_KEY` di Lite berbeda dengan secret Worker. |
| Chat membuat percakapan baru setiap pesan | Tag `telegramchat` gagal tersimpan; cek `POST /api/conversations` di log. |
| Bot diam saja | Token salah, atau `getUpdates` bentrok dengan webhook. Hapus webhook dulu dengan `set-webhook.mjs --delete`. |
| APK tidak bisa install | Aktifkan "Install unknown apps"; APK ditandatangani debug key, bukan Play Store. |
