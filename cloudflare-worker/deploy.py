#!/usr/bin/env python3
"""Deploy the EXELYN control-plane Worker with the Cloudflare API.

Required environment (or a .env.deploy file next to this script):
  CLOUDFLARE_API_TOKEN   token with Workers Scripts:Edit
  CLOUDFLARE_ACCOUNT_ID
  E2B_API_KEY
  CONTROL_API_KEY        key the Canvas SPA sends as VITE_SESSION_API_KEY
  AGENT_KEY              OH_SESSION_API_KEYS_0 baked into the exelyn-agent template
"""

import json
import os
import sys
import urllib.error
import urllib.request

API = "https://api.cloudflare.com/client/v4"
SCRIPT = os.environ.get("WORKER_NAME", "exelyn-control")
HERE = os.path.dirname(os.path.abspath(__file__))


def load_env(path):
    if not os.path.exists(path):
        return
    for line in open(path):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())


def api(token, method, path, body=None):
    data = None
    headers = {"Authorization": f"Bearer {token}"}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(API + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{method} {path} -> {error.code}: {error.read().decode()[:1000]}")


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"missing {name}")
    return value


SECRETS = (
    "E2B_API_KEY",
    "CONTROL_API_KEY",
    "AGENT_KEY",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_WEBHOOK_SECRET",
)

# Every ES module the Worker is built from: worker.js is the entry point and
# re-exports nothing, sandbox.js holds the E2B lifecycle, github.js the GitHub
# routes, and telegram.js/telegram-core.mjs the Telegram bridge.
MODULES = ("worker.js", "sandbox.js", "github.js", "telegram.js", "telegram-core.mjs")

# KV namespace that holds the linked GitHub token (`GITHUB_STORE`). A namespace
# id is not a credential, so it lives here; override with GITHUB_KV_ID.
GITHUB_KV_ID = os.environ.get("GITHUB_KV_ID", "b44439699b7f460bbcd69291495d5e8c")


def upload(token, account):
    bindings = []
    missing = []
    for name in SECRETS:
        value = os.environ.get(name, "").strip()
        if value:
            bindings.append({"type": "secret_text", "name": name, "text": value})
        else:
            missing.append(name)
    bindings += [
        {"type": "plain_text", "name": "E2B_TEMPLATE", "text": os.environ.get("E2B_TEMPLATE", "exelyn-agent")},
        {"type": "plain_text", "name": "E2B_AGENT_PORT", "text": os.environ.get("E2B_AGENT_PORT", "8000")},
        {"type": "plain_text", "name": "E2B_PREVIEW_PORT", "text": os.environ.get("E2B_PREVIEW_PORT", "3000")},
        {"type": "plain_text", "name": "E2B_SANDBOX_TIMEOUT", "text": os.environ.get("E2B_SANDBOX_TIMEOUT", "3600")},
        {
            "type": "plain_text",
            "name": "LLM_PROXY_BASE_URL",
            "text": os.environ.get(
                "LLM_PROXY_BASE_URL",
                "https://exelyn-coarena-proxy.vercel.app/api/v1",
            ),
        },
        {"type": "plain_text", "name": "LLM_MODEL", "text": os.environ.get("LLM_MODEL", "openai/exelyn-v2")},
        {
            "type": "plain_text",
            "name": "ALLOWED_ORIGINS",
            "text": os.environ.get(
                "ALLOWED_ORIGINS",
                "https://exelyn-ai-cloud.vercel.app,http://localhost:3001,http://localhost:5173",
            ),
        },
        {
            "type": "plain_text",
            "name": "TELEGRAM_ALLOWED_CHAT_IDS",
            "text": os.environ.get("TELEGRAM_ALLOWED_CHAT_IDS", ""),
        },
        {
            "type": "plain_text",
            "name": "TELEGRAM_WORKING_DIR",
            "text": os.environ.get("TELEGRAM_WORKING_DIR", "/workspace/project"),
        },
        {
            "type": "plain_text",
            "name": "TELEGRAM_AGENT_PROFILE",
            "text": os.environ.get("TELEGRAM_AGENT_PROFILE", "default"),
        },
        {
            "type": "plain_text",
            "name": "TELEGRAM_TURN_TIMEOUT_MS",
            "text": os.environ.get("TELEGRAM_TURN_TIMEOUT_MS", "20000"),
        },
    ]
    if GITHUB_KV_ID:
        bindings.append(
            {
                "type": "kv_namespace",
                "name": "GITHUB_STORE",
                "namespace_id": GITHUB_KV_ID,
            }
        )
    if os.environ.get("LLM_PROXY_KEY"):
        bindings.append(
            {
                "type": "secret_text",
                "name": "LLM_PROXY_KEY",
                "text": os.environ["LLM_PROXY_KEY"],
            }
        )
    metadata = {
        "main_module": "worker.js",
        "compatibility_date": "2026-01-01",
        "bindings": bindings,
    }
    if missing:
        # The API never returns secret values, so a redeploy from a machine
        # without them keeps the deployed ones instead of blanking the Worker.
        metadata["keep_bindings"] = ["secret_text"]
        print(f"keeping deployed secrets: {', '.join(missing)}")

    boundary = "----exelynboundary1234"

    def part(name, filename, payload):
        return (
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; '
            f'filename="{filename}"\r\nContent-Type: application/javascript+module\r\n\r\n'.encode()
            + payload
            + b"\r\n"
        )

    body = b"".join(
        [
            f'--{boundary}\r\nContent-Disposition: form-data; name="metadata"\r\n'
            f"Content-Type: application/json\r\n\r\n{json.dumps(metadata)}\r\n".encode(),
            *[
                part(module, module, open(os.path.join(HERE, module), "rb").read())
                for module in MODULES
            ],
            f"--{boundary}--\r\n".encode(),
        ]
    )
    request = urllib.request.Request(
        f"{API}/accounts/{account}/workers/scripts/{SCRIPT}",
        data=body,
        method="PUT",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"upload failed -> {error.code}: {error.read().decode()[:1000]}")


def ensure_subdomain(token, account):
    result = api(token, "GET", f"/accounts/{account}/workers/subdomain").get("result") or {}
    if result.get("subdomain"):
        return result["subdomain"]
    wanted = os.environ.get("WORKERS_SUBDOMAIN", "exelyn")
    api(token, "PUT", f"/accounts/{account}/workers/subdomain", {"subdomain": wanted})
    return wanted


def main():
    load_env(os.path.join(HERE, ".env.deploy"))
    token = required("CLOUDFLARE_API_TOKEN")
    account = required("CLOUDFLARE_ACCOUNT_ID")

    upload(token, account)
    print(f"uploaded {SCRIPT}")

    api(token, "POST", f"/accounts/{account}/workers/scripts/{SCRIPT}/subdomain", {"enabled": True})
    subdomain = ensure_subdomain(token, account)
    print(f"https://{SCRIPT}.{subdomain}.workers.dev")


if __name__ == "__main__":
    sys.exit(main())
