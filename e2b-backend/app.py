"""EXELYN's E2B-backed agent backend.

The Canvas is a static SPA, so it needs one stable origin for HTTP and
WebSocket traffic. This service owns one E2B sandbox, runs the OpenHands agent
server inside it, and proxies the Canvas protocol to the sandbox's public URL.

Port 8000 (agent server) and the preview port (default 3000) are exposed with
E2B's ``sandbox.get_host(port)``. The agent server URL is used server-side by
the proxy; the preview URL is returned to the browser so the Browser panel can
iframe it directly.
"""

from __future__ import annotations

import asyncio
import json
import urllib.parse
from typing import Any

import httpx
import websockets
from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

from config import (
    ALLOWED_ORIGINS,
    CONTROL_API_KEY,
    E2B_IDLE_CHECK_SECONDS,
    E2B_PREVIEW_PORT,
    HOP_BY_HOP,
)
from sandbox_manager import MANAGER, SandboxError

app = FastAPI(title="EXELYN E2B backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


def _authorized(request: Request) -> bool:
    if not CONTROL_API_KEY:
        return True
    supplied = request.headers.get("x-session-api-key") or ""
    if not supplied:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            supplied = auth[7:].strip()
    return supplied == CONTROL_API_KEY


def _unauthorized() -> JSONResponse:
    return JSONResponse({"error": "unauthorized"}, status_code=401)


def _error_response(error: Exception) -> JSONResponse:
    return JSONResponse(
        {
            "error": "e2b sandbox unavailable",
            "detail": f"{type(error).__name__}: {error}",
        },
        status_code=503,
    )


@app.on_event("startup")
def _warmup() -> None:
    import threading
    import time

    def idle_monitor() -> None:
        while True:
            time.sleep(max(5, E2B_IDLE_CHECK_SECONDS))
            MANAGER.expire_if_idle()

    threading.Thread(target=MANAGER.warmup, daemon=True).start()
    threading.Thread(target=idle_monitor, daemon=True).start()


@app.get("/health")
def health() -> dict[str, Any]:
    info = MANAGER.info()
    return {
        "status": "ok",
        "backend": "e2b",
        "configured": info.get("configured", False),
        "ready": info.get("ready", False),
        "sandbox_id": info.get("sandbox_id"),
        "error": info.get("error"),
    }


@app.get("/e2b/status")
def e2b_status(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    return JSONResponse(MANAGER.info())


@app.api_route("/e2b/sandbox", methods=["GET", "POST"])
async def e2b_sandbox(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    try:
        info = await asyncio.to_thread(MANAGER.ensure)
    except Exception as error:  # noqa: BLE001 - report the E2B failure
        return _error_response(error)
    return JSONResponse(info)


@app.delete("/e2b/sandbox")
async def e2b_delete(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    await asyncio.to_thread(MANAGER.stop)
    return JSONResponse({"stopped": True})


@app.get("/e2b/logs")
def e2b_logs(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    return JSONResponse({"log": MANAGER.log_tail()})


@app.post("/preview/expose")
async def preview_expose(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    try:
        payload = await request.json()
    except Exception:  # noqa: BLE001 - an empty body means port 3000
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    try:
        port = int(payload.get("port", E2B_PREVIEW_PORT))
    except (TypeError, ValueError):
        return JSONResponse({"error": "port must be an integer"}, status_code=400)
    if not 1 <= port <= 65535:
        return JSONResponse(
            {"error": "port must be between 1 and 65535"}, status_code=400
        )
    try:
        url = await asyncio.to_thread(MANAGER.preview_url, port)
    except Exception as error:  # noqa: BLE001 - report the E2B failure
        return _error_response(error)
    return JSONResponse({"url": url, "port": port, "mode": "e2b"})


@app.get("/preview/status")
def preview_status(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    MANAGER.touch()
    return JSONResponse({"mode": "e2b", "ports": [E2B_PREVIEW_PORT]})


@app.post("/preview/stop")
def preview_stop(request: Request) -> JSONResponse:
    if not _authorized(request):
        return _unauthorized()
    return JSONResponse({"stopped": True})


async def _agent_target(path: str) -> dict[str, Any]:
    info = await asyncio.to_thread(MANAGER.ensure)
    if not info.get("ready"):
        raise SandboxError(info.get("error") or "sandbox is not ready")
    return info


def _proxy_headers(request: Request, agent_key: str) -> dict[str, str]:
    headers = {
        key: value
        for key, value in request.headers.items()
        if key.lower() not in HOP_BY_HOP
        and key.lower() not in {"host", "x-session-api-key", "authorization"}
    }
    headers["x-session-api-key"] = agent_key
    return headers


@app.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
async def agent_proxy(path: str, request: Request) -> Response:
    if request.method == "OPTIONS":
        return Response(status_code=204)
    # /server_info is deliberately unauthenticated in the agent-server protocol;
    # the Canvas compatibility probe reads it before it has a usable key.
    if path != "server_info" and not _authorized(request):
        return _unauthorized()
    try:
        info = await _agent_target(path)
    except Exception as error:  # noqa: BLE001 - report boot failures to Canvas
        return _error_response(error)

    target = f"{info['agent_url']}/{path}"
    if request.url.query:
        target = f"{target}?{request.url.query}"

    client = httpx.AsyncClient(timeout=httpx.Timeout(300.0, connect=10.0))
    try:
        upstream = await client.send(
            client.build_request(
                request.method,
                target,
                headers=_proxy_headers(request, MANAGER.agent_key),
                content=await request.body(),
            ),
            stream=True,
        )
    except Exception as error:  # noqa: BLE001 - the sandbox may be restarting
        await client.aclose()
        return _error_response(error)

    async def body():
        try:
            async for chunk in upstream.aiter_raw():
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        body(),
        status_code=upstream.status_code,
        headers={
            key: value
            for key, value in upstream.headers.items()
            if key.lower() not in HOP_BY_HOP and key.lower() != "content-length"
        },
        media_type=upstream.headers.get("content-type"),
    )


@app.websocket("/sockets/{path:path}")
async def agent_websocket(websocket: WebSocket, path: str) -> None:
    await websocket.accept()
    try:
        info = await asyncio.to_thread(MANAGER.ensure)
    except Exception:  # noqa: BLE001 - close with a protocol error
        await websocket.close(code=1011)
        return

    target = f"wss://{urllib.parse.urlparse(info['agent_url']).netloc}/sockets/{path}"
    if websocket.url.query:
        target = f"{target}?{websocket.url.query}"

    try:
        async with websockets.connect(
            target, max_size=None, open_timeout=20
        ) as upstream:
            if not CONTROL_API_KEY:
                await upstream.send(
                    json.dumps(
                        {
                            "type": "auth",
                            "session_api_key": MANAGER.agent_key,
                        }
                    )
                )

            async def upstream_to_client() -> None:
                async for message in upstream:
                    if isinstance(message, bytes):
                        await websocket.send_bytes(message)
                    else:
                        await websocket.send_text(message)

            task = asyncio.create_task(upstream_to_client())
            try:
                while True:
                    message = await websocket.receive()
                    if message["type"] == "websocket.disconnect":
                        break
                    MANAGER.touch()
                    text = message.get("text")
                    if text is not None:
                        try:
                            frame = json.loads(text)
                            if frame.get("type") == "auth":
                                if (
                                    CONTROL_API_KEY
                                    and frame.get("session_api_key")
                                    != CONTROL_API_KEY
                                ):
                                    await websocket.close(code=1008)
                                    return
                                frame["session_api_key"] = MANAGER.agent_key
                                text = json.dumps(frame)
                        except (ValueError, TypeError):
                            pass
                        await upstream.send(text)
                    elif message.get("bytes") is not None:
                        await upstream.send(message["bytes"])
            finally:
                task.cancel()
    except Exception:  # noqa: BLE001 - client disconnect is normal
        pass
    finally:
        try:
            await websocket.close()
        except RuntimeError:
            pass
