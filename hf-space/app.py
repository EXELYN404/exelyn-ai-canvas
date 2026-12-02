"""Tiny Qwen2.5-Coder behind an OpenAI-compatible API on port 7860.

The Space hardware is whatever Hugging Face gives this account (ZeroGPU, a
small CPU container), so the model is picked from the RAM actually available
and llama.cpp is told to use a 2048-token context with a single slot. That
keeps the footprint near the GGUF size instead of the KV cache.
"""

import json
import os
import urllib.request
import threading
import time

import gradio as gr
from fastapi import Request, WebSocket
from starlette.applications import Starlette
from starlette.routing import WebSocketRoute
from fastapi.responses import JSONResponse, Response, StreamingResponse
from huggingface_hub import hf_hub_download
from llama_cpp import Llama

try:
    import spaces

    @spaces.GPU(duration=1)
    def gpu_probe() -> str:
        """ZeroGPU refuses to start a Space that declares no GPU function."""
        return "ok"

except ImportError:  # local run: the decorator only exists on the Hub
    pass

ALIAS = os.environ.get("MODEL_ALIAS", "Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF:Q4_K_M")
CTX = int(os.environ.get("LLAMA_CTX", "2048"))
THREADS = int(os.environ.get("LLAMA_THREADS", str(min(4, max(2, os.cpu_count() or 2)))))

CANDIDATES = [
    ("Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF", "qwen2.5-coder-0.5b-instruct-q4_k_m.gguf", 0.0),
    ("Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF", "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf", 8.0),
]

_state = {"model": None, "name": None, "error": None}
_lock = threading.Lock()


def total_ram_gb() -> float:
    """The container limit, not the host's memory: sysconf reports 2 TB here."""
    for path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            raw = open(path).read().strip()
            if raw.isdigit() and int(raw) < 10**13:
                return int(raw) / 1024**3
        except OSError:
            continue
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024**3
    except (ValueError, OSError, AttributeError):
        return 2.0


def pick_candidate(ram_gb: float):
    """The largest candidate whose RAM floor fits; the list is ascending."""
    best = CANDIDATES[0]
    for candidate in CANDIDATES:
        if ram_gb >= candidate[2]:
            best = candidate
    return best[0], best[1]


def load_model() -> None:
    ram = total_ram_gb()
    repo, filename = pick_candidate(ram)
    print(f"[exelyn] ram={ram:.1f}GB model={repo}/{filename}", flush=True)
    try:
        path = hf_hub_download(repo_id=repo, filename=filename, local_dir="/tmp/gguf")
        model = Llama(
            model_path=path,
            n_ctx=CTX,
            n_threads=THREADS,
            n_batch=128,
            use_mlock=False,
            verbose=False,
        )
        # The first generation pages the GGUF in from disk (~80 s here); do it
        # at startup so the first user request is not the one paying for it.
        model("hello", max_tokens=8)
        _state["model"] = model
        _state["name"] = f"{repo}:Q4_K_M"
        print(f"[exelyn] ready {_state['name']}", flush=True)
    except Exception as error:  # keep the Space up so /health can explain
        _state["error"] = f"{type(error).__name__}: {error}"
        print(f"[exelyn] load failed: {_state['error']}", flush=True)


threading.Thread(target=load_model, daemon=True).start()


def completion_chunks(messages, temperature, max_tokens):
    model = _state["model"]
    return model.create_chat_completion(
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
        stream=True,
    )


with gr.Blocks(title="EXELYN Coder") as demo:
    gr.Markdown("### EXELYN Coder\n`/v1/chat/completions` · `Authorization: Bearer sk-no-key`")
    info = gr.Markdown("Memuat model…")

    def status() -> str:
        if _state["model"] is None:
            return f"Memuat… {_state['error'] or ''}"
        return f"Siap: `{_state['name']}` · RAM {total_ram_gb():.1f} GB · ctx {CTX}"

    demo.load(status, None, info)


# Hugging Face's edge buffers proxied bodies unless told not to, which turns a
# token stream into one blob at the end. Every streamed response carries these.
STREAMING_HEADERS = {
    "cache-control": "no-cache, no-transform",
    "x-accel-buffering": "no",
    "x-proxy-buffering": "no",
}


def openai_error(message: str, code: int = 400) -> JSONResponse:
    return JSONResponse(
        {"error": {"message": message, "type": "invalid_request_error"}},
        status_code=code,
    )


def wait_for_model(timeout: float = 300.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if _state["model"] is not None:
            return True
        time.sleep(0.5)
    return False


def health():
    ok = _state["model"] is not None
    return JSONResponse(
        {"ok": ok, "model": _state["name"], "error": _state["error"], "ram_gb": round(total_ram_gb(), 1)},
        status_code=200 if ok else 503,
    )


def models():
    return {
        "object": "list",
        "data": [{"id": _state["name"] or ALIAS, "object": "model", "created": int(time.time()), "owned_by": "exelyn"}],
    }

async def chat_completions(request: Request):
    body = await request.json()
    messages = body.get("messages") or []
    if not messages:
        return openai_error("messages is required")
    if not wait_for_model():
        return openai_error(_state["error"] or "model still loading", 503)
    temperature = float(body.get("temperature") or 0.2)
    max_tokens = int(body.get("max_tokens") or 512)
    created = int(time.time())

    if not body.get("stream"):
        result = _state["model"].create_chat_completion(
            messages=messages, temperature=temperature, max_tokens=max_tokens, stream=False
        )
        result["model"] = _state["name"] or ALIAS
        result["created"] = created
        return JSONResponse(result)




    def event_stream():
        for chunk in completion_chunks(messages, temperature, max_tokens):
            chunk["model"] = _state["name"] or ALIAS
            chunk["created"] = created
            yield "data: " + json.dumps(chunk) + "\n\n"
    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers=STREAMING_HEADERS,
    )


demo.launch(server_name="0.0.0.0", server_port=7860, ssr_mode=False, prevent_thread_lock=True)

# Gradio only builds its FastAPI app during launch, so the OpenAI routes are
# attached to the instance that is actually serving - not to a pre-launch copy.
demo.app.add_api_route("/health", health, methods=["GET"])
demo.app.add_api_route("/v1/models", models, methods=["GET"])
demo.app.add_api_route("/v1/chat/completions", chat_completions, methods=["POST"])
# ─── Agent server (canvas backend) ───────────────────────────────────────────
# The canvas speaks the OpenHands agent-server protocol, so that server runs
# here on loopback and everything that is not Gradio's or the coder's /v1 is
# proxied to it. It is launched through `uv run --with`, because
# openhands-agent-server needs pydantic>=2.14.4 while gradio 5.49.1 pins
# pydantic<2.12 - they cannot share one environment.

AGENT_PORT = int(os.environ.get("AGENT_PORT", "8000"))
AGENT_BASE = f"http://127.0.0.1:{AGENT_PORT}"
AGENT_WS_BASE = f"ws://127.0.0.1:{AGENT_PORT}"
AGENT_LOG = "/tmp/agent-server.log"
_agent = {"proc": None, "error": None}

HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
}


# ─── Agent identity ──────────────────────────────────────────────────────────
# The agent server's built-in prompt opens with the SDK's own identity line
# ("You are OpenHands agent, ..."). The SDK reads SOUL.md from the user
# persistence dir when it is imported, so seeding that file renames the agent
# and leaves the rest of the system prompt untouched.
SOUL_TEXT = (
    "You are EXELYN AI agent, a helpful AI assistant that can interact"
    " with a computer to solve tasks.\n"
    "When you refer to yourself or this product, say EXELYN AI, never OpenHands."
)


def soul_path() -> str:
    base = os.environ.get("OH_PERSISTENCE_DIR") or os.path.join(
        os.path.expanduser("~"), ".openhands"
    )
    return os.path.join(base, "SOUL.md")


def seed_soul() -> None:
    path = soul_path()
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(SOUL_TEXT)
        print(f"[exelyn] soul seeded: {path}", flush=True)
    except OSError as error:  # noqa: BLE001 - the Space still serves without it
        print(f"[exelyn] soul seed failed: {type(error).__name__}: {error}", flush=True)


seed_soul()


def start_agent_server() -> None:
    import shutil
    import subprocess

    uv = shutil.which("uv")
    if not uv:
        _agent["error"] = "uv not installed"
        print(f"[exelyn] {_agent['error']}", flush=True)
        return

    cmd = [
        uv,
        "run",
        "--quiet",
        "--python",
        "3.12",
        "--with",
        "openhands-agent-server==1.65.0",
        "agent-server",
        "--host",
        "127.0.0.1",
        "--port",
        str(AGENT_PORT),
    ]
    print(f"[exelyn] starting agent server via uv", flush=True)
    with open(AGENT_LOG, "ab") as log:
        _agent["proc"] = subprocess.Popen(cmd, stdout=log, stderr=log)


threading.Thread(target=start_agent_server, daemon=True).start()


def seed_profile(model: str, base_url: str, api_key: str) -> None:
    """The profile store is empty on a fresh disk; write the default profile into it."""
    import time
    import urllib.request

    body = json.dumps(
        {"llm": {"model": model, "base_url": base_url, "api_key": api_key}}
    ).encode()
    for attempt in range(1, 7):
        try:
            request = urllib.request.Request(
                f"{AGENT_BASE}/api/profiles/default",
                data=body,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=30) as response:
                print(f"[exelyn] profile seeded: {response.status}", flush=True)
            return
        except Exception as error:  # noqa: BLE001 - retry while the server boots
            print(f"[exelyn] seed attempt {attempt}: {type(error).__name__}", flush=True)
            time.sleep(5)


def activate_profile() -> None:
    """Fetching the profile runs the server's backfill, then it can be activated."""
    for attempt in range(1, 7):
        try:
            urllib.request.urlopen(f"{AGENT_BASE}/api/profiles/default", timeout=15).read()
            request = urllib.request.Request(
                f"{AGENT_BASE}/api/profiles/default/activate",
                data=b"{}",
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=20) as response:
                print(f"[exelyn] profile activated: {response.status}", flush=True)
            return
        except Exception as error:  # noqa: BLE001 - activation is best effort
            print(f"[exelyn] activate attempt {attempt}: {type(error).__name__}", flush=True)
            time.sleep(5)


# Settings that keep a free, rate-limited route responsive. Without streaming
# the canvas shows nothing until the whole completion lands; a high reasoning
# effort and the per-action LLM security analyzer each add a full model call.
FAST_LLM_SETTINGS = {
    "stream": True,
    "reasoning_effort": "low",
    "extended_thinking_budget": 1024,
    "temperature": 0.2,
    "num_retries": 2,
    "retry_multiplier": 2.0,
    "retry_min_wait": 2,
    "retry_max_wait": 15,
    "timeout": 120,
    "stream_idle_timeout": 120,
}
FAST_AGENT_SETTINGS = {"tool_concurrency_limit": 4}
FAST_CONVERSATION_SETTINGS = {"security_analyzer": None, "max_iterations": 120}


def apply_settings(model: str, base_url: str, api_key: str) -> None:
    """PATCH the LLM plus the responsiveness settings the canvas reads back."""
    import urllib.request

    with urllib.request.urlopen(f"{AGENT_BASE}/api/settings", timeout=15) as response:
        llm = json.load(response)["agent_settings"]["llm"]
    llm.update(FAST_LLM_SETTINGS)
    llm.update({"model": model, "base_url": base_url, "api_key": api_key})
    body = {
        "agent_settings_diff": {"llm": llm, **FAST_AGENT_SETTINGS},
        "conversation_settings_diff": FAST_CONVERSATION_SETTINGS,
    }
    request = urllib.request.Request(
        f"{AGENT_BASE}/api/settings",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        print(f"[exelyn] settings applied: {response.status} {model} stream=on", flush=True)


def configure_llm() -> None:
    """Re-apply the LLM settings after every restart; the Space disk is ephemeral."""
    import time

    model = os.environ.get("LLM_MODEL")
    base_url = os.environ.get("LLM_BASE_URL")
    api_key = os.environ.get("LLM_API_KEY")
    if not (model and base_url and api_key):
        return

    # Order matters: activating the profile re-derives the agent's LLM block
    # from the profile (model/base_url/api_key only), so the responsiveness
    # settings must be written after activation or they are overwritten.
    for _ in range(180):
        try:
            seed_profile(model, base_url, api_key)
            activate_profile()
            apply_settings(model, base_url, api_key)
            return
        except Exception as error:  # noqa: BLE001 - the agent server may still be booting
            print(f"[exelyn] configure retry: {type(error).__name__}: {error}", flush=True)
            time.sleep(5)


threading.Thread(target=configure_llm, daemon=True).start()


def seed_workspace() -> None:
    """The canvas refuses to start without a workspace and the disk is ephemeral."""
    import time
    import urllib.request

    payload = {
        "workspaces": [
            {"id": "exelyn", "name": "EXELYN Workspace", "path": "/tmp/exelyn-workspace"}
        ]
    }
    body = json.dumps(payload).encode()
    for _ in range(180):
        try:
            with urllib.request.urlopen(f"{AGENT_BASE}/api/workspaces", timeout=10) as response:
                existing = json.load(response).get("workspaces") or []
            if existing:
                print(f"[exelyn] workspace already present: {existing[0].get('id')}", flush=True)
                return
            request = urllib.request.Request(
                f"{AGENT_BASE}/api/workspaces",
                data=body,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=30) as response:
                print(f"[exelyn] workspace seeded: {response.status}", flush=True)
            return
        except Exception:  # noqa: BLE001 - the agent server may still be booting
            time.sleep(5)


threading.Thread(target=seed_workspace, daemon=True).start()


def agent_health():
    import urllib.request

    alive = _agent["proc"] is not None and _agent["proc"].poll() is None
    detail = ""
    if alive:
        try:
            with urllib.request.urlopen(f"{AGENT_BASE}/health", timeout=10) as response:
                detail = response.read(300).decode(errors="replace")
        except Exception as error:  # noqa: BLE001
            detail = f"{type(error).__name__}: {error}"
    return JSONResponse(
        {
            "process_alive": alive,
            "boot_error": _agent["error"],
            "detail": detail[:300],
            "coder_model": _state.get("name"),
        }
    )


def agent_logs():
    try:
        with open(AGENT_LOG, "rb") as handle:
            data = handle.read()[-4000:]
        return JSONResponse({"log": data.decode(errors="replace")})
    except OSError as error:
        return JSONResponse({"log": f"{type(error).__name__}: {error}"})


AUTOMATION_STUBS = {
    "api/automation/health": {"status": "ok", "enabled": False},
    "api/automation/sdk-version": {"version": "0.0.0-exelyn", "sdk_version": "0.0.0-exelyn"},
    "api/automation/v1/capabilities": {
        "eventSources": [],
        "eventTypes": {},
        "eventTypesBySource": {},
    },
}


def automation_stub(path: str, method: str) -> JSONResponse | None:
    """Automation service is not deployed; answer its probes so the canvas stays quiet."""
    if not path.startswith("api/automation/"):
        return None
    if path in AUTOMATION_STUBS:
        return JSONResponse(AUTOMATION_STUBS[path], headers={"cache-control": "no-store"})
    if path.endswith("/telemetry/consent"):
        return JSONResponse({"consent": False})
    if path.endswith("/health"):
        return JSONResponse({"status": "ok", "enabled": False})
    if method == "GET":
        return JSONResponse({"items": [], "automations": [], "total": 0, "runs": []})
    return JSONResponse({"status": "disabled", "detail": "Automation service is not deployed"})


async def agent_proxy(path: str, request: Request):
    stub = automation_stub(path, request.method)
    if stub is not None:
        return stub

    import httpx

    import asyncio

    client = httpx.AsyncClient(timeout=httpx.Timeout(300.0, connect=10.0))
    body = await request.body()
    upstream = None
    error = None
    for attempt in range(12):  # a cold Space needs ~60s before the agent answers
        try:
            upstream = await client.send(
                client.build_request(
                    request.method,
                    f"{AGENT_BASE}/{path}",
                    params=request.query_params,
                    headers={
                        k: v
                        for k, v in request.headers.items()
                        if k.lower() not in HOP_BY_HOP
                    },
                    content=body,
                ),
                stream=True,
            )
            break
        except Exception as exc:  # noqa: BLE001 - the agent server may still be booting
            error = exc
            await asyncio.sleep(5)

    if upstream is None:
        await client.aclose()
        return JSONResponse(
            {
                "error": "agent server unavailable",
                "detail": f"{type(error).__name__}: {error}",
                "boot_error": _agent["error"],
            },
            status_code=503,
        )

    async def relay():
        try:
            async for chunk in upstream.aiter_raw():
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        relay(),
        status_code=upstream.status_code,
        headers={
            **{
                k: v
                for k, v in upstream.headers.items()
                if k.lower() not in HOP_BY_HOP
            },
            **cors_headers(request),
            **STREAMING_HEADERS,
        },
        media_type=upstream.headers.get("content-type"),
    )


async def agent_websocket(websocket: WebSocket, path: str = ""):
    import asyncio

    import websockets

    await websocket.accept()
    target = f"{AGENT_WS_BASE}/{path}"
    if websocket.url.query:
        target = f"{target}?{websocket.url.query}"
    try:
        async with websockets.connect(target, max_size=None) as upstream:

            async def pump():
                async for message in upstream:
                    if isinstance(message, bytes):
                        await websocket.send_bytes(message)
                    else:
                        await websocket.send_text(message)

            task = asyncio.create_task(pump())
            try:
                while True:
                    message = await websocket.receive()
                    if message["type"] == "websocket.disconnect":
                        break
                    if message.get("bytes") is not None:
                        await upstream.send(message["bytes"])
                    elif message.get("text") is not None:
                        await upstream.send(message["text"])
            finally:
                task.cancel()
    except Exception:  # noqa: BLE001 - socket already open, closing is enough
        pass
    finally:
        try:
            await websocket.close()
        except RuntimeError:
            pass


def cors_headers(request: Request) -> dict:
    origin = request.headers.get("origin")
    if not origin:
        return {}
    return {
        "access-control-allow-origin": origin,
        "access-control-allow-credentials": "true",
        "access-control-allow-methods": request.headers.get("access-control-request-method")
        or "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        "access-control-allow-headers": request.headers.get("access-control-request-headers")
        or "content-type, x-session-api-key",
        "access-control-max-age": "600",
        "access-control-expose-headers": "*",
        "vary": "origin",
    }


async def cors_preflight(request: Request):
    return Response(status_code=204, headers=cors_headers(request))


def soul():
    path = soul_path()
    try:
        return JSONResponse({"path": path, "text": open(path, encoding="utf-8").read()})
    except OSError as error:
        return JSONResponse({"path": path, "error": f"{type(error).__name__}: {error}"}, status_code=503)


demo.app.add_api_route("/soul", soul, methods=["GET"])
demo.app.add_api_route("/agent-health", agent_health, methods=["GET"])
demo.app.add_api_route("/agent-logs", agent_logs, methods=["GET"])
demo.app.add_api_route("/{path:path}", cors_preflight, methods=["OPTIONS"])
demo.app.add_api_route(
    "/{path:path}",
    agent_proxy,
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
demo.app.websocket("/{path:path}")(agent_websocket)


async def sockets_proxy(websocket: WebSocket):
    await agent_websocket(websocket, "sockets/" + websocket.path_params["path"])


async def ws_echo(websocket: WebSocket):
    await websocket.accept()
    await websocket.send_text("pong")
    await websocket.close()


# Gradio owns the app's own websocket routes and answers anything else with 403,
# so the agent socket lives under a mounted sub-app the router can match first.
sockets_app = Starlette(routes=[WebSocketRoute("/{path:path}", sockets_proxy)])
demo.app.mount("/sockets", sockets_app)
demo.app.websocket("/ws-echo")(ws_echo)

while True:
    time.sleep(3600)
