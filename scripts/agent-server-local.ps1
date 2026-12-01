# EXELYN AI — jalankan agent server di PC sendiri (Windows), tanpa kartu kredit.
# Pakai: powershell -ExecutionPolicy Bypass -File scripts\agent-server-local.ps1
$ErrorActionPreference = "Stop"
$port = if ($env:AGENT_PORT) { $env:AGENT_PORT } else { "8000" }

if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
  Write-Host "Memasang uv (package runner Python)..." -ForegroundColor Cyan
  powershell -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"
  $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
}

Write-Host "Menjalankan agent server di http://127.0.0.1:$port ..." -ForegroundColor Green
Write-Host "Biarkan jendela ini terbuka. Tekan Ctrl+C untuk berhenti." -ForegroundColor DarkGray
uvx --from openhands-agent-server agent-server --port $port
