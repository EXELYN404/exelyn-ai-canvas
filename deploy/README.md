# Deploy satu VPS: canvas + agent server

Cocok kalau tidak ada kartu kredit dan ini bukan pemakaian pribadi: satu VPS murah,
pembayaran bisa transfer bank/QRIS/e-wallet, dua container (agent + Caddy).

## 1. Siapkan VPS

Minimal 2 vCPU / 2 GB RAM (4 GB lebih nyaman), Ubuntu 22.04/24.04, Docker terpasang.

## 2. Build canvas lalu unggah

```bash
# lokal, dengan VITE_BACKEND_BASE_URL=https://DOMAIN-ANDA
npm ci && npm run build          # menghasilkan ./build
scp -r build deploy root@VPS:/opt/exelyn/
```

## 3. Jalankan

```bash
cd /opt/exelyn/deploy
cat > .env <<'EOF'
LLM_API_KEY=...
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=...
SESSION_API_KEY=<hex 48>
EOF
DOMAIN=app.domain-anda.com docker compose up -d --build
```

Caddy mengambil sertifikat TLS otomatis. Canvas dilayani dari `/`, agent server dari
`/api`, `/socket`, `/health` di domain yang sama — jadi `VITE_BACKEND_BASE_URL`
cukup diisi `https://app.domain-anda.com`.

## 4. Pembayaran tanpa kartu

VPS lokal yang menerima transfer/QRIS/e-wallet (harga per Des 2026, cek ulang):
IDCloudHost, Biznet Gio (Neo Lite), Rumahweb, Contabo (transfer), Hetzner (PayPal).
Perkiraan: Rp 70.000-150.000 per bulan untuk 2 vCPU / 2-4 GB.
