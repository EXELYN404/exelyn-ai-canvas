#!/usr/bin/env bash
# EXELYN AI — jalankan agent server di mesin sendiri (Linux/macOS), tanpa kartu kredit.
set -euo pipefail
PORT="${AGENT_PORT:-8000}"

if ! command -v uv >/dev/null 2>&1; then
  echo "Memasang uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

echo "Menjalankan agent server di http://127.0.0.1:${PORT} ..."
exec uvx --from openhands-agent-server agent-server --port "$PORT"
