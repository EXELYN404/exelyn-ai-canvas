"""Tiny Qwen2.5-Coder behind an OpenAI-compatible API on port 7860.

The Space hardware is whatever Hugging Face gives this account (ZeroGPU, a
small CPU container), so the model is picked from the RAM actually available
and llama.cpp is told to use a 2048-token context with a single slot. That
keeps the footprint near the GGUF size instead of the KV cache.
"""

import asyncio
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.parse
import urllib.request
import uuid
from collections import deque
from dataclasses import dataclass

import gradio as gr
import httpx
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


# ─── LLM fallback proxy ──────────────────────────────────────────────────────
# The agent server reaches the free models through this loopback endpoint. The
# chain can mix gateways, so one provider's rate limit or outage does not take
# the whole chain down. Providers without a key are skipped at boot.
LLM_PROXY_BASE = "http://127.0.0.1:7860/llm-proxy/v1"
LLM_KEY = os.environ.get("LLM_API_KEY") or ""
LLM_PRIMARY = os.environ.get("LLM_MODEL", "openai/kilo-auto/free")

LLM_COOLDOWN_SECONDS = 90
LLM_PROVIDER_COOLDOWN_SECONDS = 120
LLM_PROVIDER_AUTH_COOLDOWN_SECONDS = 600
LLM_HEADER_TIMEOUT = 20.0
LLM_FIRST_TOKEN_TIMEOUT = 15.0
LLM_NONSTREAM_TIMEOUT = 120.0
RETRYABLE_LLM_STATUS = {403, 404, 408, 409, 425, 429, 500, 502, 503, 504}


def _int_env(name: str, default: int) -> int:
    try:
        return max(1, int(os.environ.get(name, str(default))))
    except ValueError:
        return default


LLM_PROVIDER_RPM = _int_env("LLM_PROVIDER_RPM", 60)


def bare_model(model: str) -> str:
    """LiteLLM prefixes the provider (``openai/``); the upstream wants the id."""
    return model[len("openai/") :] if model.startswith("openai/") else model


def _csv_env(name: str, default: str) -> tuple[str, ...]:
    return tuple(
        item.strip()
        for item in os.environ.get(name, default).split(",")
        if item.strip()
    )


@dataclass(frozen=True)
class LlmProvider:
    name: str
    base_url: str
    api_key: str
    models: tuple[str, ...]


def _provider(
    name: str,
    base_env: str,
    base_default: str,
    key_envs: tuple[str, ...],
    models_env: str,
    models_default: str,
) -> LlmProvider:
    api_key = next(
        (os.environ[env] for env in key_envs if os.environ.get(env)), ""
    )
    return LlmProvider(
        name=name,
        base_url=os.environ.get(base_env, base_default).rstrip("/"),
        api_key=api_key,
        models=_csv_env(models_env, models_default),
    )


# Fastest/most reliable first. A provider only enters the chain when its key is
# present, so a Space with only LLM_API_KEY keeps the original Kilo behavior.
LLM_PROVIDERS = [
    provider
    for provider in [
        _provider(
            "kilo",
            "KILO_BASE_URL",
            "https://api.kilo.ai/api/openrouter",
            ("KILO_API_KEY", "LLM_API_KEY"),
            "KILO_MODELS",
            "kilo-auto/free,nvidia/nemotron-3.5-lightning:free,"
            "baidu/ernie-5.5-flash-preview:free,openrouter/free",
        ),
        _provider(
            "openai",
            "OPENAI_BASE_URL",
            "https://api.openai.com/v1",
            ("OPENAI_API_KEY",),
            "OPENAI_MODELS",
            "gpt-4.1-mini,gpt-4o-mini",
        ),
        _provider(
            "hf-router",
            "HF_ROUTER_BASE_URL",
            "https://router.huggingface.co/v1",
            ("HF_ROUTER_API_KEY", "HF_TOKEN"),
            "HF_ROUTER_MODELS",
            "",
        ),
        _provider(
            "github-models",
            "GITHUB_MODELS_BASE_URL",
            "https://models.inference.ai.azure.com",
            ("GITHUB_MODELS_TOKEN", "GITHUB_TOKEN"),
            "GITHUB_MODELS_MODELS",
            "gpt-4o-mini,gpt-4.1-mini",
        ),
    ]
    if provider.api_key and provider.models
]
_primary_model = bare_model(LLM_PRIMARY)
LLM_FALLBACKS = [
    model
    for provider in LLM_PROVIDERS
    for model in provider.models
    if not (provider.name == "kilo" and model == _primary_model)
]

_llm_cooldown: dict[str, float] = {}
_llm_provider_cooldown: dict[str, float] = {}
_llm_provider_hits: dict[str, deque[float]] = {}
_llm_recent: list[dict] = []
_llm_lock = threading.Lock()


def _prune_hits(hits: deque[float], now: float) -> None:
    while hits and hits[0] <= now - 60:
        hits.popleft()


def _note_provider_hit(provider: str) -> None:
    now = time.time()
    with _llm_lock:
        hits = _llm_provider_hits.setdefault(provider, deque())
        _prune_hits(hits, now)
        hits.append(now)


def llm_chain(requested: str) -> list[tuple[LlmProvider, str]]:
    wanted = bare_model(requested or LLM_PRIMARY)
    pairs: list[tuple[LlmProvider, str]] = []
    seen: set[tuple[str, str]] = set()

    def add(provider: LlmProvider, model: str) -> None:
        key = (provider.name, model)
        if key not in seen:
            seen.add(key)
            pairs.append((provider, model))

    # Keep the requested model on its own gateway first, then widen the chain.
    for provider in LLM_PROVIDERS:
        if wanted in provider.models:
            add(provider, wanted)
    for provider in LLM_PROVIDERS:
        for model in provider.models:
            add(provider, model)

    now = time.time()
    with _llm_lock:
        for hits in _llm_provider_hits.values():
            _prune_hits(hits, now)
        cooling_models = {
            key for key, until in _llm_cooldown.items() if until > now
        }
        cooling_providers = {
            name
            for name, until in _llm_provider_cooldown.items()
            if until > now
        }
        quota_used = {
            name: len(hits)
            for name, hits in _llm_provider_hits.items()
            if hits
        }

    def pressure(pair: tuple[LlmProvider, str]) -> tuple[bool, bool, bool]:
        provider, model = pair
        return (
            provider.name in cooling_providers,
            f"{provider.name}:{model}" in cooling_models,
            quota_used.get(provider.name, 0) >= LLM_PROVIDER_RPM,
        )

    return sorted(pairs, key=pressure)


def llm_cool(provider: str, model: str) -> None:
    with _llm_lock:
        _llm_cooldown[f"{provider}:{model}"] = (
            time.time() + LLM_COOLDOWN_SECONDS
        )


def llm_warm(provider: str, model: str) -> None:
    with _llm_lock:
        _llm_cooldown.pop(f"{provider}:{model}", None)


def llm_provider_cool(provider: str, seconds: int) -> None:
    with _llm_lock:
        _llm_provider_cooldown[provider] = time.time() + seconds


def llm_provider_warm(provider: str) -> None:
    with _llm_lock:
        _llm_provider_cooldown.pop(provider, None)


def record_llm(
    provider: str,
    model: str,
    seconds: float,
    outcome: str,
    ttfb: float | None = None,
) -> None:
    entry = {
        "provider": provider,
        "model": model,
        "ms": int(seconds * 1000),
        "outcome": outcome,
        "at": int(time.time()),
    }
    if ttfb is not None:
        entry["ttfb_ms"] = int(ttfb * 1000)
    with _llm_lock:
        _llm_recent.append(entry)
        del _llm_recent[:-20]


def skip_model(model: str, primary: str, status: int) -> bool:
    """Whether another model may succeed where this one failed."""
    if status in RETRYABLE_LLM_STATUS:
        return True
    # A fallback rejecting the payload (unsupported param, model rule) should
    # not end the chain; the primary's own 400 is a real client error.
    return model != primary and status in (400, 422)


def llm_authorized(request: Request) -> bool:
    import hmac

    if not LLM_KEY:
        return False
    return hmac.compare_digest(
        request.headers.get("authorization", ""), f"Bearer {LLM_KEY}"
    )


def _provider_headers(provider: LlmProvider) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {provider.api_key}",
        "Content-Type": "application/json",
    }


def _cool_after_failure(
    provider: LlmProvider, model: str, status: int | None
) -> None:
    llm_cool(provider.name, model)
    if status == 401:
        llm_provider_cool(
            provider.name, LLM_PROVIDER_AUTH_COOLDOWN_SECONDS
        )
    elif status is None or status in {429, 500, 502, 503, 504}:
        llm_provider_cool(provider.name, LLM_PROVIDER_COOLDOWN_SECONDS)


async def llm_proxy_chat(request: Request):
    if not llm_authorized(request):
        return JSONResponse(
            {"error": {"message": "unauthorized"}}, status_code=401
        )
    try:
        payload = await request.json()
    except Exception:  # noqa: BLE001 - a malformed body is a client error
        return JSONResponse(
            {"error": {"message": "invalid json"}}, status_code=400
        )

    timeout = httpx.Timeout(connect=10.0, read=180.0, write=60.0, pool=10.0)
    last_status = 503
    last_body = b'{"error":{"message":"no model available"}}'
    streaming = bool(payload.get("stream"))
    primary = bare_model(payload.get("model") or LLM_PRIMARY)
    chain = llm_chain(payload.get("model", ""))
    if not chain:
        return JSONResponse(
            {
                "error": {
                    "message": "no LLM provider configured; set LLM_API_KEY "
                    "or OPENAI_API_KEY"
                }
            },
            status_code=503,
        )

    client = httpx.AsyncClient(timeout=timeout)
    handed_off = False
    try:
        for provider, model in chain:
            url = provider.base_url + "/chat/completions"
            headers = _provider_headers(provider)
            body = {**payload, "model": model}
            _note_provider_hit(provider.name)
            started = time.time()
            try:
                if streaming:
                    upstream = await asyncio.wait_for(
                        client.send(
                            client.build_request(
                                "POST", url, json=body, headers=headers
                            ),
                            stream=True,
                        ),
                        LLM_HEADER_TIMEOUT,
                    )
                    if upstream.status_code >= 400:
                        last_status = upstream.status_code
                        last_body = await upstream.aread()
                        await upstream.aclose()
                        if skip_model(model, primary, upstream.status_code):
                            record_llm(
                                provider.name,
                                model,
                                time.time() - started,
                                f"http {last_status}",
                            )
                            _cool_after_failure(
                                provider, model, upstream.status_code
                            )
                            continue
                        return Response(
                            last_body,
                            status_code=last_status,
                            media_type="application/json",
                        )
                    # A model can accept the request and then stall before the
                    # first token. Wait for that token here so a stalled model
                    # is replaced before any header reaches the client.
                    chunks = upstream.aiter_bytes()
                    try:
                        first = await asyncio.wait_for(
                            chunks.__anext__(), LLM_FIRST_TOKEN_TIMEOUT
                        )
                    except (
                        asyncio.TimeoutError,
                        StopAsyncIteration,
                        httpx.HTTPError,
                    ):
                        await upstream.aclose()
                        last_status = 504
                        last_body = b'{"error":{"message":"no first token"}}'
                        record_llm(
                            provider.name,
                            model,
                            time.time() - started,
                            "no first token",
                        )
                        _cool_after_failure(provider, model, None)
                        continue

                    ttfb = time.time() - started
                    llm_warm(provider.name, model)
                    llm_provider_warm(provider.name)
                    # The response body is streamed after this handler returns,
                    # so the client and upstream must outlive it.
                    handed_off = True

                    async def relay(
                        first=first,
                        rest=chunks,
                        source=upstream,
                        owner=client,
                        provider_name=provider.name,
                        chosen=model,
                        began=started,
                        first_token_at=ttfb,
                    ):
                        outcome = "ok"
                        try:
                            yield first
                            async for chunk in rest:
                                yield chunk
                        except Exception as error:  # noqa: BLE001 - a dead
                            # upstream ends the stream; LiteLLM then retries.
                            outcome = type(error).__name__
                            print(
                                f"[exelyn] stream ended: {outcome}",
                                flush=True,
                            )
                        finally:
                            await source.aclose()
                            await owner.aclose()
                            record_llm(
                                provider_name,
                                chosen,
                                time.time() - began,
                                outcome,
                                first_token_at,
                            )

                    return StreamingResponse(
                        relay(),
                        media_type="text/event-stream",
                        headers={
                            **STREAMING_HEADERS,
                            "x-exelyn-model": model,
                            "x-exelyn-provider": provider.name,
                        },
                    )

                upstream = await asyncio.wait_for(
                    client.post(url, json=body, headers=headers),
                    LLM_NONSTREAM_TIMEOUT,
                )
                if upstream.status_code >= 400:
                    last_status = upstream.status_code
                    last_body = upstream.content
                    if skip_model(model, primary, upstream.status_code):
                        record_llm(
                            provider.name,
                            model,
                            time.time() - started,
                            f"http {last_status}",
                        )
                        _cool_after_failure(
                            provider, model, upstream.status_code
                        )
                        continue
                    return Response(
                        last_body,
                        status_code=last_status,
                        media_type="application/json",
                    )
                llm_warm(provider.name, model)
                llm_provider_warm(provider.name)
                record_llm(
                    provider.name, model, time.time() - started, "ok"
                )
                return Response(
                    upstream.content,
                    status_code=200,
                    media_type="application/json",
                    headers={
                        "x-exelyn-model": model,
                        "x-exelyn-provider": provider.name,
                    },
                )
            except (
                asyncio.TimeoutError,
                httpx.TimeoutException,
                httpx.TransportError,
            ) as error:
                last_status = 504
                last_body = json.dumps(
                    {"error": {"message": str(error)[:200]}}
                ).encode()
                record_llm(
                    provider.name,
                    model,
                    time.time() - started,
                    type(error).__name__,
                )
                _cool_after_failure(provider, model, None)
    finally:
        if not handed_off:
            await client.aclose()

    return Response(
        last_body, status_code=last_status, media_type="application/json"
    )


def llm_proxy_health():
    now = time.time()
    with _llm_lock:
        for hits in _llm_provider_hits.values():
            _prune_hits(hits, now)
        model_cooling = {
            name: round(until - now, 1)
            for name, until in _llm_cooldown.items()
            if until > now
        }
        provider_cooling = {
            name: round(until - now, 1)
            for name, until in _llm_provider_cooldown.items()
            if until > now
        }
        quota = {
            name: len(hits) for name, hits in _llm_provider_hits.items()
        }
        recent = list(reversed(_llm_recent))[:10]
    return JSONResponse(
        {
            "primary": _primary_model,
            "providers": [
                {
                    "name": provider.name,
                    "models": list(provider.models),
                    "quota_used": quota.get(provider.name, 0),
                    "quota_limit": LLM_PROVIDER_RPM,
                    "cooling_seconds": provider_cooling.get(provider.name),
                }
                for provider in LLM_PROVIDERS
            ],
            "fallbacks": LLM_FALLBACKS,
            "cooling": model_cooling,
            "provider_cooling": provider_cooling,
            "recent": recent,
        }
    )

demo.launch(server_name="0.0.0.0", server_port=7860, ssr_mode=False, prevent_thread_lock=True)

# Gradio only builds its FastAPI app during launch, so the OpenAI routes are
# attached to the instance that is actually serving - not to a pre-launch copy.
demo.app.add_api_route("/health", health, methods=["GET"])
demo.app.add_api_route("/v1/models", models, methods=["GET"])
demo.app.add_api_route("/v1/chat/completions", chat_completions, methods=["POST"])
demo.app.add_api_route(
    "/llm-proxy/v1/chat/completions", llm_proxy_chat, methods=["POST"]
)
demo.app.add_api_route("/llm-proxy/health", llm_proxy_health, methods=["GET"])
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
    env = os.environ.copy()
    # Reuse the Space's persistent volume for uv's package and Python caches so
    # a restart does not download the agent server and interpreter again.
    if os.path.isdir("/data") and os.access("/data", os.W_OK):
        env.setdefault("UV_CACHE_DIR", "/data/.cache/uv")
        env.setdefault("UV_PYTHON_INSTALL_DIR", "/data/.cache/uv-python")
    # The agent server owns every conversation sandbox. If it dies, the canvas
    # reports "sandbox no longer available" and the proxy answers 503 forever,
    # so supervise it instead of starting it once.
    while True:
        with open(AGENT_LOG, "ab") as log:
            proc = subprocess.Popen(cmd, stdout=log, stderr=log, env=env)
        _agent["proc"] = proc
        configure = globals().get("configure_llm")
        if configure:
            threading.Thread(target=configure, daemon=True).start()
        code = proc.wait()
        print(f"[exelyn] agent server exited with {code}; restarting", flush=True)
        time.sleep(3)


threading.Thread(target=start_agent_server, daemon=True).start()


def seed_profile(model: str, base_url: str, api_key: str) -> None:
    """Write the app-owned default LLM profile.

    Conversations are launched from the agent profile, which resolves its LLM
    from this named profile, not from ``/api/settings``. The profile is the one
    place that must carry both the responsive settings and the fallback proxy
    endpoint; seeding only model/base_url/api_key left every conversation on
    the SDK defaults (300 s timeout, 5 retries, high reasoning budget), so a
    free route stalled for a minute per turn.
    """
    import json as jsonlib
    import time
    import urllib.error
    import urllib.request

    body = jsonlib.dumps(
        {
            "llm": {
                **FAST_LLM_SETTINGS,
                "model": model,
                "base_url": base_url,
                "api_key": api_key,
            }
        }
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
                print(f"[exelyn] profile saved: {response.status}", flush=True)
            return
        except urllib.error.HTTPError as error:
            # A 4xx is a real problem (bad config); only retry while booting.
            if error.code < 500:
                print(
                    f"[exelyn] profile rejected: {error.code}",
                    flush=True,
                )
                return
            print(
                f"[exelyn] seed attempt {attempt}: HTTP {error.code}",
                flush=True,
            )
            time.sleep(5)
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
# The condenser only ran after 240 events, so a coding task could resend ~40k
# tokens on every turn. Trigger on tokens too and condense down to about half.
CONDENSER_SETTINGS = {
    "condenser_kind": "llm_summarizing",
    "enabled": True,
    "max_size": 120,
    "max_tokens": 24000,
    "keep_first": 2,
    "minimum_progress": 0.1,
}


def apply_settings(model: str, base_url: str, api_key: str) -> None:
    """PATCH the LLM plus the responsiveness settings the canvas reads back."""
    import urllib.request

    with urllib.request.urlopen(f"{AGENT_BASE}/api/settings", timeout=15) as response:
        llm = json.load(response)["agent_settings"]["llm"]
    llm.update(FAST_LLM_SETTINGS)
    llm.update({"model": model, "base_url": base_url, "api_key": api_key})
    body = {
        "agent_settings_diff": {
            "llm": llm,
            "condenser": CONDENSER_SETTINGS,
            **FAST_AGENT_SETTINGS,
        },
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


def apply_condenser() -> None:
    """Give the live default profile the token-bounded condenser.

    Settings only reach a profile when it is seeded, and a Space that is already
    running has its profile on disk, so update the active profile in place too.
    """
    import urllib.request

    with urllib.request.urlopen(
        f"{AGENT_BASE}/api/agent-profiles", timeout=15
    ) as response:
        listing = json.load(response)
    active = listing.get("active_agent_profile_id")
    name = next(
        (
            item.get("name")
            for item in listing.get("profiles", [])
            if item.get("id") == active
        ),
        None,
    )
    if name != "default":
        return
    with urllib.request.urlopen(
        f"{AGENT_BASE}/api/agent-profiles/{name}", timeout=15
    ) as response:
        profile = json.load(response).get("profile") or {}
    current = profile.get("condenser") or {}
    if (
        current.get("max_tokens")
        and current.get("max_tokens") <= CONDENSER_SETTINGS["max_tokens"]
        and current.get("max_size", 240) <= CONDENSER_SETTINGS["max_size"]
    ):
        return
    profile["condenser"] = {**current, **CONDENSER_SETTINGS}
    request = urllib.request.Request(
        f"{AGENT_BASE}/api/agent-profiles/{name}",
        data=json.dumps(profile).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        print(f"[exelyn] condenser applied: {response.status}", flush=True)


_configure_lock = threading.Lock()


def configure_llm() -> None:
    """Re-apply the LLM settings after every restart; the Space disk is ephemeral."""
    import time

    with _configure_lock:
        # The Space's disk is ephemeral, so the seeded profile must be rebuilt
        # on every boot. Only the key is mandatory; the model and endpoint fall
        # back to the free Kilo route when their secrets are not set.
        model = LLM_PRIMARY
        # The agent server talks to the loopback fallback proxy, not to Kilo
        # directly, so a 429/5xx moves to another free model before the user
        # sees anything.
        base_url = LLM_PROXY_BASE
        api_key = LLM_KEY
        if not api_key:
            return

        # Order matters: activating the profile re-derives the agent's LLM block
        # from the profile (model/base_url/api_key only), so the responsiveness
        # settings must be written after activation or they are overwritten.
        for _ in range(180):
            try:
                seed_profile(model, base_url, api_key)
                activate_profile()
                apply_settings(model, base_url, api_key)
                apply_condenser()
                return
            except Exception as error:  # noqa: BLE001 - the agent server may still be booting
                print(f"[exelyn] configure retry: {type(error).__name__}: {error}", flush=True)
                time.sleep(5)


threading.Thread(target=configure_llm, daemon=True).start()


def seed_workspace() -> None:
    """Keep the default workspace registered across every agent-server restart.

    The disk is ephemeral, so a restarted agent server comes back with an empty
    workspace store and the canvas then has nothing to launch into.
    """
    import time
    import urllib.request

    workspace = {"id": "exelyn", "name": "EXELYN Workspace", "path": "/tmp/exelyn-workspace"}
    body = json.dumps({"workspaces": [workspace]}).encode()
    try:
        os.makedirs(workspace["path"], exist_ok=True)
    except OSError:
        pass
    while True:
        try:
            with urllib.request.urlopen(f"{AGENT_BASE}/api/workspaces", timeout=10) as response:
                existing = json.load(response).get("workspaces") or []
            if not any(item.get("path") == workspace["path"] for item in existing):
                request = urllib.request.Request(
                    f"{AGENT_BASE}/api/workspaces",
                    data=body,
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(request, timeout=30) as response:
                    print(f"[exelyn] workspace seeded: {response.status}", flush=True)
        except Exception:  # noqa: BLE001 - the agent server may still be booting
            pass
        time.sleep(15)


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


# ─── GitHub repository context ───────────────────────────────────────────────
# Canvas signs users in with Supabase, which returns the GitHub OAuth provider
# token in the redirect fragment. The browser hands that token here once and it
# is stored per Supabase user; no endpoint ever returns it. Repo listing,
# branch listing, file reads and `git clone` all run here, so GitHub API calls
# and the credential stay server-side.

SUPABASE_URL = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY") or ""
GITHUB_STORE = os.environ.get("EXELYN_GITHUB_STORE", "/tmp/exelyn-github.json")
REPO_ROOT = os.environ.get("EXELYN_REPO_ROOT", "/tmp/exelyn-repos")
GITHUB_API = "https://api.github.com"
GITHUB_HEADERS = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "EXELYN-AI",
}
GITHUB_NAME = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
GITHUB_BRANCH = re.compile(r"^[A-Za-z0-9._/-]{1,200}$")


def valid_branch(branch: str) -> bool:
    """Reject refs git would refuse, and values that could look like flags."""
    if not GITHUB_BRANCH.match(branch):
        return False
    return not (
        branch.startswith(("-", "/", "."))
        or branch.endswith(("/", ".", ".lock"))
        or ".." in branch
        or "//" in branch
        or "@{" in branch
    )


CONVERSATION_ID = re.compile(r"^[A-Za-z0-9_-]{4,100}$")

_github_lock = threading.Lock()
_github_state = {"users": {}, "conversations": {}}
_supabase_users = {}
_clone_lock = threading.Lock()


def load_github_state() -> None:
    try:
        with open(GITHUB_STORE, encoding="utf-8") as handle:
            data = json.load(handle)
        _github_state["users"] = data.get("users") or {}
        _github_state["conversations"] = data.get("conversations") or {}
    except (OSError, ValueError):
        pass


def save_github_state() -> None:
    try:
        os.makedirs(os.path.dirname(GITHUB_STORE) or ".", exist_ok=True)
        temporary = GITHUB_STORE + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            json.dump(_github_state, handle)
        try:
            os.chmod(temporary, 0o600)
        except OSError:
            pass
        os.replace(temporary, GITHUB_STORE)
    except OSError as error:  # noqa: BLE001 - losing the cache only forces a reconnect
        print(f"[exelyn] github store save failed: {error}", flush=True)


load_github_state()


def github_json(request: Request, payload, status: int = 200) -> JSONResponse:
    return JSONResponse(
        payload,
        status_code=status,
        headers={**cors_headers(request), "cache-control": "no-store"},
    )


async def supabase_user(request: Request):
    """Resolve the Supabase user behind the bearer token, or None."""
    header = request.headers.get("authorization") or ""
    if not header.lower().startswith("bearer "):
        return None
    token = header.split(None, 1)[1].strip()
    if not token or not SUPABASE_URL or not SUPABASE_ANON_KEY:
        return None
    now = time.time()
    cached = _supabase_users.get(token)
    if cached and cached[1] > now:
        return cached[0]
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "apikey": SUPABASE_ANON_KEY,
                    "Authorization": f"Bearer {token}",
                },
            )
    except httpx.HTTPError:
        return None
    if response.status_code != 200:
        return None
    user = response.json()
    if len(_supabase_users) > 500:
        _supabase_users.clear()
    _supabase_users[token] = (user, now + 60)
    return user


def github_record(user_id: str):
    with _github_lock:
        record = _github_state["users"].get(user_id)
        return dict(record) if record else None


def forget_github_token(user_id: str) -> None:
    with _github_lock:
        if _github_state["users"].pop(user_id, None) is not None:
            save_github_state()


async def github_identity(request: Request):
    """Return (user, record, error_response)."""
    user = await supabase_user(request)
    if not user:
        return (
            None,
            None,
            github_json(
                request,
                {
                    "error": "not_authenticated",
                    "message": "Sesi login tidak valid. Masuk lagi.",
                },
                401,
            ),
        )
    record = github_record(user["id"])
    if not record or not record.get("token"):
        return (
            user,
            None,
            github_json(
                request,
                {
                    "error": "github_not_connected",
                    "message": "Hubungkan akun GitHub dulu untuk memilih repositori.",
                },
                401,
            ),
        )
    return user, record, None


def github_failure(request: Request, response: httpx.Response) -> JSONResponse:
    reset = response.headers.get("x-ratelimit-reset") or ""
    remaining = response.headers.get("x-ratelimit-remaining")
    if response.status_code == 401:
        return github_json(
            request,
            {
                "error": "github_token_invalid",
                "message": "Token GitHub tidak valid. Hubungkan ulang akun GitHub.",
            },
            401,
        )
    if response.status_code == 429 or remaining == "0":
        return github_json(
            request,
            {
                "error": "github_rate_limited",
                "message": "Batas API GitHub tercapai. Coba lagi nanti.",
                "reset_at": int(reset) if reset.isdigit() else None,
            },
            429,
        )
    if response.status_code == 403:
        return github_json(
            request,
            {
                "error": "github_forbidden",
                "message": "Akses repositori ditolak. Pastikan izin `repo` sudah disetujui.",
            },
            403,
        )
    try:
        message = response.json().get("message")
    except ValueError:
        message = None
    return github_json(
        request,
        {"error": "github_error", "message": message or f"GitHub API {response.status_code}"},
        response.status_code,
    )


async def github_request(
    request: Request,
    record: dict,
    path: str,
    params: dict | None = None,
):
    """Return (response, error_response) for one GitHub REST call."""
    try:
        async with httpx.AsyncClient(timeout=45.0, follow_redirects=True) as client:
            response = await client.get(
                GITHUB_API + path,
                params=params,
                headers={**GITHUB_HEADERS, "Authorization": f"Bearer {record['token']}"},
            )
    except httpx.HTTPError as error:
        print(f"[exelyn] github request failed: {type(error).__name__}", flush=True)
        return None, github_json(
            request,
            {
                "error": "github_unreachable",
                "message": "Tidak bisa menghubungi GitHub. Coba lagi.",
            },
            502,
        )
    if response.status_code >= 400:
        return None, github_failure(request, response)
    return response, None


def repo_item(repo: dict) -> dict:
    owner = repo.get("owner") or {}
    return {
        "id": repo.get("id"),
        "name": repo.get("name"),
        "full_name": repo.get("full_name"),
        "owner": {"login": owner.get("login"), "avatar_url": owner.get("avatar_url")},
        "private": bool(repo.get("private")),
        "default_branch": repo.get("default_branch"),
        "description": repo.get("description"),
        "updated_at": repo.get("updated_at"),
        "html_url": repo.get("html_url"),
        "language": repo.get("language"),
    }


async def github_session_get(request: Request):
    user = await supabase_user(request)
    if not user:
        return github_json(
            request,
            {"error": "not_authenticated", "message": "Sesi login tidak valid."},
            401,
        )
    record = github_record(user["id"])
    return github_json(
        request,
        {
            "connected": bool(record and record.get("token")),
            "login": (record or {}).get("login"),
            "avatar_url": (record or {}).get("avatar_url"),
            "scopes": (record or {}).get("scopes") or [],
        },
    )


async def github_session_post(request: Request):
    user = await supabase_user(request)
    if not user:
        return github_json(
            request,
            {"error": "not_authenticated", "message": "Sesi login tidak valid."},
            401,
        )
    try:
        body = await request.json()
    except ValueError:
        return github_json(request, {"error": "invalid_body", "message": "Body JSON tidak valid."}, 400)
    token = str(body.get("provider_token") or "").strip()
    if not token:
        return github_json(
            request,
            {"error": "missing_provider_token", "message": "Token GitHub tidak ditemukan."},
            400,
        )
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(
                f"{GITHUB_API}/user",
                headers={**GITHUB_HEADERS, "Authorization": f"Bearer {token}"},
            )
    except httpx.HTTPError:
        return github_json(
            request,
            {"error": "github_unreachable", "message": "Tidak bisa menghubungi GitHub."},
            502,
        )
    if response.status_code != 200:
        return github_json(
            request,
            {
                "error": "github_token_invalid",
                "message": "Token GitHub tidak valid. Coba hubungkan ulang.",
            },
            400,
        )
    profile = response.json()
    scopes = [
        scope.strip()
        for scope in (response.headers.get("x-oauth-scopes") or "").split(",")
        if scope.strip()
    ]
    record = {
        "token": token,
        "login": profile.get("login"),
        "avatar_url": profile.get("avatar_url"),
        "scopes": scopes,
        "updated_at": time.time(),
    }
    with _github_lock:
        _github_state["users"][user["id"]] = record
        save_github_state()
    print(f"[exelyn] github linked for {profile.get('login')}", flush=True)
    return github_json(
        request,
        {
            "connected": True,
            "login": record["login"],
            "avatar_url": record["avatar_url"],
            "scopes": scopes,
        },
    )


async def github_session_delete(request: Request):
    user = await supabase_user(request)
    if user:
        forget_github_token(user["id"])
    return Response(status_code=204, headers=cors_headers(request))


async def github_repos(request: Request):
    user, record, error = await github_identity(request)
    if error:
        return error
    query = (request.query_params.get("q") or "").strip()
    try:
        page = max(1, int(request.query_params.get("page") or 1))
    except ValueError:
        page = 1
    if query:
        # Search covers public repositories plus anything the token can see,
        # which is how a user finds an org repo without paging through all of
        # them.
        response, error = await github_request(
            request,
            record,
            "/search/repositories",
            params={"q": f"{query} in:name", "per_page": 30, "page": page},
        )
    else:
        response, error = await github_request(
            request,
            record,
            "/user/repos",
            params={
                "per_page": 100,
                "page": page,
                "sort": "updated",
                "affiliation": "owner,collaborator,organization_member",
            },
        )
    if error:
        if error.status_code == 401:
            forget_github_token(user["id"])
        return error
    payload = response.json()
    if isinstance(payload, dict):
        raw_items = payload.get("items") or []
        total = payload.get("total_count")
    else:
        # /user/repos returns a bare list; /search/repositories an object.
        raw_items = payload
        total = None
    items = [repo_item(repo) for repo in raw_items]
    return github_json(
        request,
        {"items": items, "total": total, "has_more": len(items) == (30 if query else 100)},
    )


async def github_branches(request: Request):
    user, record, error = await github_identity(request)
    if error:
        return error
    owner = request.path_params.get("owner", "")
    repo = request.path_params.get("repo", "")
    if not GITHUB_NAME.match(owner) or not GITHUB_NAME.match(repo):
        return github_json(request, {"error": "invalid_repository", "message": "Nama repositori tidak valid."}, 400)
    response, error = await github_request(
        request,
        record,
        f"/repos/{urllib.parse.quote(owner)}/{urllib.parse.quote(repo)}/branches",
        params={"per_page": 100},
    )
    if error:
        if error.status_code == 401:
            forget_github_token(user["id"])
        return error
    branches = [
        {
            "name": branch.get("name"),
            "protected": bool(branch.get("protected")),
            "sha": (branch.get("commit") or {}).get("sha"),
        }
        for branch in response.json()
    ]
    return github_json(request, {"items": branches})


async def github_tree(request: Request):
    user, record, error = await github_identity(request)
    if error:
        return error
    owner = request.path_params.get("owner", "")
    repo = request.path_params.get("repo", "")
    branch = request.query_params.get("branch") or ""
    if (
        not GITHUB_NAME.match(owner)
        or not GITHUB_NAME.match(repo)
        or not valid_branch(branch)
    ):
        return github_json(request, {"error": "invalid_request", "message": "Repositori atau branch tidak valid."}, 400)
    response, error = await github_request(
        request,
        record,
        f"/repos/{urllib.parse.quote(owner)}/{urllib.parse.quote(repo)}/git/trees/"
        f"{urllib.parse.quote(branch, safe='')}",
        params={"recursive": "1"},
    )
    if error:
        if error.status_code == 401:
            forget_github_token(user["id"])
        return error
    payload = response.json()
    items = [
        {
            "path": entry.get("path"),
            "type": entry.get("type"),
            "size": entry.get("size"),
        }
        for entry in (payload.get("tree") or [])[:5000]
    ]
    return github_json(
        request,
        {"items": items, "truncated": bool(payload.get("truncated")) or len(payload.get("tree") or []) > 5000},
    )


def prune_clones(max_age_seconds: int = 24 * 3600) -> None:
    """Drop stale checkouts; the Space disk is small and disposable anyway."""
    try:
        entries = list(os.scandir(REPO_ROOT))
    except OSError:
        return
    cutoff = time.time() - max_age_seconds
    for entry in entries:
        try:
            if entry.is_dir() and entry.stat().st_mtime < cutoff:
                shutil.rmtree(entry.path, ignore_errors=True)
        except OSError:
            pass


def clone_repository(owner: str, repo: str, branch: str, token: str) -> str:
    os.makedirs(REPO_ROOT, exist_ok=True)
    # Each launch gets its own checkout so two conversations never share a
    # working tree (and one conversation cannot reset another's edits).
    key = (
        f"{owner}__{repo}__{hashlib.sha1(branch.encode()).hexdigest()[:10]}"
        f"-{uuid.uuid4().hex[:8]}"
    )
    destination = os.path.join(REPO_ROOT, key)
    with _clone_lock:
        prune_clones()
        temporary = destination + ".tmp"
        shutil.rmtree(temporary, ignore_errors=True)
        credentials = base64.b64encode(f"x-access-token:{token}".encode()).decode()
        environment = {
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            # Applied to every git process (including submodules) and never
            # written to .git/config, so the token is not persisted on disk.
            "GIT_CONFIG_COUNT": "1",
            "GIT_CONFIG_KEY_0": "http.https://github.com/.extraheader",
            "GIT_CONFIG_VALUE_0": f"AUTHORIZATION: basic {credentials}",
        }
        result = subprocess.run(
            [
                "git",
                "clone",
                "--depth",
                "1",
                "--branch",
                branch,
                "--single-branch",
                f"https://github.com/{owner}/{repo}.git",
                temporary,
            ],
            env=environment,
            capture_output=True,
            text=True,
            timeout=900,
        )
        if result.returncode != 0:
            shutil.rmtree(temporary, ignore_errors=True)
            detail = (result.stderr or "").strip().splitlines()
            raise RuntimeError(detail[-1] if detail else f"git clone exited {result.returncode}")
        os.replace(temporary, destination)
        return destination


def register_workspace(path: str, name: str) -> None:
    """Make the checkout visible in the canvas workspace list (best effort)."""
    workspace = {
        "id": hashlib.sha1(path.encode()).hexdigest()[:12],
        "name": name,
        "path": path,
    }
    body = json.dumps({"workspaces": [workspace]}).encode()
    try:
        request = urllib.request.Request(
            f"{AGENT_BASE}/api/workspaces",
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=20):
            pass
    except Exception:  # noqa: BLE001 - the conversation still starts in `path`
        pass


async def github_workspace(request: Request):
    user, record, error = await github_identity(request)
    if error:
        return error
    try:
        body = await request.json()
    except ValueError:
        return github_json(request, {"error": "invalid_body", "message": "Body JSON tidak valid."}, 400)
    owner = str(body.get("owner") or "").strip()
    repo = str(body.get("repo") or "").strip()
    branch = str(body.get("branch") or "").strip()
    if (
        not GITHUB_NAME.match(owner)
        or not GITHUB_NAME.match(repo)
        or not valid_branch(branch)
    ):
        return github_json(
            request,
            {"error": "invalid_request", "message": "Repositori atau branch tidak valid."},
            400,
        )
    try:
        working_dir = await asyncio.to_thread(
            clone_repository, owner, repo, branch, record["token"]
        )
    except Exception as error:  # noqa: BLE001 - report a clean message to the UI
        print(f"[exelyn] clone failed {owner}/{repo}@{branch}: {error}", flush=True)
        return github_json(
            request,
            {
                "error": "clone_failed",
                "message": "Gagal clone repositori. Pastikan akses dan branch masih tersedia.",
            },
            502,
        )
    full_name = f"{owner}/{repo}"
    asyncio.get_running_loop().run_in_executor(
        None, register_workspace, working_dir, f"{full_name} ({branch})"
    )
    return github_json(
        request,
        {"working_dir": working_dir, "full_name": full_name, "branch": branch},
    )


async def github_conversation_get(request: Request):
    user = await supabase_user(request)
    if not user:
        return github_json(request, {"error": "not_authenticated", "message": "Sesi login tidak valid."}, 401)
    conversation_id = request.path_params.get("conversation_id", "")
    if not CONVERSATION_ID.match(conversation_id):
        return github_json(request, {"error": "invalid_request", "message": "ID percakapan tidak valid."}, 400)
    with _github_lock:
        stored = (_github_state["conversations"].get(user["id"]) or {}).get(conversation_id)
        stored = dict(stored) if stored else None
    return github_json(
        request,
        {
            "repository": (stored or {}).get("repository"),
            "branch": (stored or {}).get("branch"),
        },
    )


async def github_conversation_put(request: Request):
    user = await supabase_user(request)
    if not user:
        return github_json(request, {"error": "not_authenticated", "message": "Sesi login tidak valid."}, 401)
    conversation_id = request.path_params.get("conversation_id", "")
    if not CONVERSATION_ID.match(conversation_id):
        return github_json(request, {"error": "invalid_request", "message": "ID percakapan tidak valid."}, 400)
    try:
        body = await request.json()
    except ValueError:
        return github_json(request, {"error": "invalid_body", "message": "Body JSON tidak valid."}, 400)
    repository = body.get("repository") or {}
    branch = str(body.get("branch") or "").strip()
    owner = str(repository.get("owner") or "").strip()
    name = str(repository.get("name") or "").strip()
    if (
        not GITHUB_NAME.match(owner)
        or not GITHUB_NAME.match(name)
        or not valid_branch(branch)
    ):
        return github_json(request, {"error": "invalid_request", "message": "Repositori atau branch tidak valid."}, 400)
    selection = {
        "repository": {
            "owner": owner,
            "name": name,
            "full_name": f"{owner}/{name}",
            "default_branch": repository.get("default_branch") or branch,
        },
        "branch": branch,
        "updated_at": time.time(),
    }
    with _github_lock:
        per_user = _github_state["conversations"].setdefault(user["id"], {})
        per_user[conversation_id] = selection
        save_github_state()
    return github_json(
        request,
        {"repository": selection["repository"], "branch": selection["branch"]},
    )


async def github_conversation_delete(request: Request):
    user = await supabase_user(request)
    if not user:
        return github_json(request, {"error": "not_authenticated", "message": "Sesi login tidak valid."}, 401)
    conversation_id = request.path_params.get("conversation_id", "")
    if not CONVERSATION_ID.match(conversation_id):
        return github_json(request, {"error": "invalid_request", "message": "ID percakapan tidak valid."}, 400)
    with _github_lock:
        per_user = _github_state["conversations"].get(user["id"]) or {}
        if per_user.pop(conversation_id, None) is not None:
            save_github_state()
    return github_json(request, {"repository": None, "branch": None})


def soul():
    path = soul_path()
    try:
        return JSONResponse({"path": path, "text": open(path, encoding="utf-8").read()})
    except OSError as error:
        return JSONResponse({"path": path, "error": f"{type(error).__name__}: {error}"}, status_code=503)


demo.app.add_api_route("/soul", soul, methods=["GET"])
demo.app.add_api_route("/agent-health", agent_health, methods=["GET"])
demo.app.add_api_route("/agent-logs", agent_logs, methods=["GET"])
# Registered before the catch-all proxy below.
demo.app.add_api_route("/api/github/session", github_session_get, methods=["GET"])
demo.app.add_api_route("/api/github/session", github_session_post, methods=["POST"])
demo.app.add_api_route("/api/github/session", github_session_delete, methods=["DELETE"])
demo.app.add_api_route("/api/github/repos", github_repos, methods=["GET"])
demo.app.add_api_route(
    "/api/github/repos/{owner}/{repo}/branches", github_branches, methods=["GET"]
)
demo.app.add_api_route(
    "/api/github/repos/{owner}/{repo}/tree", github_tree, methods=["GET"]
)
demo.app.add_api_route("/api/github/workspaces", github_workspace, methods=["POST"])
demo.app.add_api_route(
    "/api/github/conversations/{conversation_id}",
    github_conversation_get,
    methods=["GET"],
)
demo.app.add_api_route(
    "/api/github/conversations/{conversation_id}",
    github_conversation_put,
    methods=["PUT"],
)
demo.app.add_api_route(
    "/api/github/conversations/{conversation_id}",
    github_conversation_delete,
    methods=["DELETE"],
)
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
