"""Configuration for the E2B-backed EXELYN agent backend."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


E2B_API_KEY = (os.environ.get("E2B_API_KEY") or "").strip()
E2B_TEMPLATE = (os.environ.get("E2B_TEMPLATE") or "code-interpreter-v1").strip()
E2B_AGENT_PORT = _int("E2B_AGENT_PORT", 8000)
E2B_PREVIEW_PORT = _int("E2B_PREVIEW_PORT", 3000)
E2B_SANDBOX_TIMEOUT = _int("E2B_SANDBOX_TIMEOUT", 3600)
E2B_BOOT_TIMEOUT = _int("E2B_BOOT_TIMEOUT", 900)
E2B_SESSION_TTL_SECONDS = _int("E2B_SESSION_TTL_SECONDS", 900)
E2B_IDLE_CHECK_SECONDS = _int("E2B_IDLE_CHECK_SECONDS", 30)
E2B_STATE_PATH = Path(
    os.environ.get("E2B_STATE_PATH", str(ROOT / ".e2b-sandbox.json"))
)

OPENHANDS_AGENT_SERVER_VERSION = (
    os.environ.get("OPENHANDS_AGENT_SERVER_VERSION") or "1.63.1"
).strip()
OPENHANDS_SDK_VERSION = (
    os.environ.get("OPENHANDS_SDK_VERSION") or OPENHANDS_AGENT_SERVER_VERSION
).strip()
UV_VERSION = (os.environ.get("E2B_UV_VERSION") or "0.13.8").strip()

LLM_PROXY_BASE_URL = (
    os.environ.get("LLM_PROXY_BASE_URL")
    or "https://exelyn-coarena-proxy.vercel.app/api/v1"
).strip()
LLM_PROXY_KEY = (os.environ.get("LLM_PROXY_KEY") or "").strip()
LLM_MODEL = (os.environ.get("LLM_MODEL") or "openai/exelyn-v2").strip()

CONTROL_API_KEY = (os.environ.get("E2B_CONTROL_API_KEY") or "").strip()
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in (
        os.environ.get(
            "EXELYN_ALLOWED_ORIGINS",
            "https://exelyn-ai-cloud.vercel.app,"
            "http://localhost:3001,http://localhost:5173",
        )
    ).split(",")
    if origin.strip()
]

HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "trailers",
    "transfer-encoding",
    "upgrade",
}
