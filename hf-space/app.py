"""EXELYN AI — Hugging Face Space runtime.

The Space is the always-on home of the agent server that the Vercel-hosted
canvas talks to. It exposes:

  GET  /health   liveness + which backend is wired
  *    /*        transparent HTTP proxy to the agent server (CORS open)
  WS   /*        websocket proxy, so streaming and terminal sockets work
  GET  /ui       Gradio status page

Run the agent server next to this process (``OPENHANDS_AGENT_SERVER_URL``
defaults to ``http://127.0.0.1:8000``); the Space's own port stays 7860.
"""

from __future__ import annotations

import os
from typing import Iterable

import gradio as gr
import httpx
import uvicorn
from fastapi import FastAPI, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

BACKEND_URL = os.environ.get("OPENHANDS_AGENT_SERVER_URL", "http://127.0.0.1:8000").rstrip("/")
BACKEND_WS_URL = BACKEND_URL.replace("https://", "wss://").replace("http://", "ws://")
ALLOWED_ORIGINS = [origin.strip() for origin in os.environ.get("EXELYN_ALLOWED_ORIGINS", "*").split(",") if origin.strip()]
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

app = FastAPI(title="EXELYN AI Space", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


def _forward_headers(headers: Iterable[tuple[str, str]]) -> dict[str, str]:
    forwarded = {key: value for key, value in headers if key.lower() not in HOP_BY_HOP}
    forwarded.setdefault("x-forwarded-host", os.environ.get("SPACE_HOST", ""))
    return forwarded


@app.get("/health")
async def health() -> JSONResponse:
    reachable = False
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            reachable = (await client.get(f"{BACKEND_URL}/health")).status_code < 500
    except httpx.HTTPError:
        reachable = False
    return JSONResponse(
        {
            "status": "ok" if reachable else "degraded",
            "service": "exelyn-ai-space",
            "backend": BACKEND_URL,
            "backend_reachable": reachable,
        }
    )


async def websocket_proxy(websocket: WebSocket, path: str) -> None:
    """Bridge a browser websocket to the agent server's socket."""
    import websockets  # imported lazily: only needed once a socket opens

    await websocket.accept()
    target = f"{BACKEND_WS_URL}/{path}"
    if websocket.url.query:
        target = f"{target}?{websocket.url.query}"
    try:
        async with websockets.connect(target, max_size=None) as upstream:
            async def pump_down() -> None:
                async for message in upstream:
                    if isinstance(message, bytes):
                        await websocket.send_bytes(message)
                    else:
                        await websocket.send_text(message)

            import asyncio

            pump = asyncio.create_task(pump_down())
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
                pump.cancel()
    except Exception:  # noqa: BLE001 - the socket is already open; just close it
        pass
    finally:
        await websocket.close()


async def http_proxy(path: str, request: Request) -> Response:
    url = f"{BACKEND_URL}/{path}"
    body = await request.body()
    client = httpx.AsyncClient(timeout=httpx.Timeout(300.0, connect=15.0))
    try:
        upstream = await client.send(
            client.build_request(
                request.method,
                url,
                params=request.query_params,
                headers=_forward_headers(request.headers.items()),
                content=body,
            ),
            stream=True,
        )
    except httpx.HTTPError as error:
        await client.aclose()
        return JSONResponse({"error": f"backend unreachable: {error}"}, status_code=502)

    headers = {k: v for k, v in upstream.headers.items() if k.lower() not in HOP_BY_HOP}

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
        headers=headers,
        media_type=upstream.headers.get("content-type"),
    )


def _status_page() -> gr.Blocks:
    with gr.Blocks(title="EXELYN AI") as demo:
        gr.Markdown(
            """
# EXELYN AI — Space runtime

This Space hosts the agent server behind the EXELYN canvas.

- `GET /health` — liveness and backend reachability
- `/*` — proxied to `OPENHANDS_AGENT_SERVER_URL`
- WebSockets are bridged for streaming and terminal sessions
            """
        )
        check = gr.Button("Check backend")
        output = gr.JSON()
        check.click(lambda: httpx.get(f"{BACKEND_URL}/health", timeout=10).json(), outputs=output)
    return demo


# Mount Gradio first: FastAPI matches routes in registration order, so the
# catch-all proxy below only sees traffic that is not the UI or its own assets.
app = gr.mount_gradio_app(app, _status_page(), path="/ui")

app.websocket("/{path:path}")(websocket_proxy)
app.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)(http_proxy)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
