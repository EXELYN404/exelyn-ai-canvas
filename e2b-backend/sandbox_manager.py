"""Create and keep one E2B sandbox running the OpenHands agent server."""

from __future__ import annotations

import base64
import json
import secrets
import threading
import time
from typing import Any, Optional

import httpx
from e2b import Sandbox

from config import (
    ALLOWED_ORIGINS,
    E2B_AGENT_PORT,
    E2B_API_KEY,
    E2B_BOOT_TIMEOUT,
    E2B_PREVIEW_PORT,
    E2B_SANDBOX_TIMEOUT,
    E2B_SESSION_TTL_SECONDS,
    E2B_STATE_PATH,
    E2B_TEMPLATE,
    LLM_MODEL,
    LLM_PROXY_BASE_URL,
    LLM_PROXY_KEY,
    OPENHANDS_AGENT_SERVER_VERSION,
    OPENHANDS_SDK_VERSION,
    UV_VERSION,
)


def _new_secret_key() -> str:
    """Fernet-compatible key: 32 url-safe base64-encoded bytes."""
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode()


def _is_valid_secret_key(value: str) -> bool:
    try:
        return len(base64.urlsafe_b64decode(value.encode())) == 32
    except Exception:
        return False


class SandboxError(RuntimeError):
    """Raised when E2B cannot provide a ready agent server."""


class SandboxManager:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._sandbox: Optional[Sandbox] = None
        self._sandbox_id: Optional[str] = None
        self._agent_key = secrets.token_urlsafe(32)
        self._secret_key = _new_secret_key()
        self._ready = False
        self._llm_configured = False
        self._error: Optional[str] = None
        self._created_at: Optional[float] = None
        self._last_activity_at: Optional[float] = None
        self._load_state()

    # ─── state ───────────────────────────────────────────────────────────────

    def _load_state(self) -> None:
        try:
            state = json.loads(E2B_STATE_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        self._sandbox_id = state.get("sandbox_id") or None
        self._agent_key = state.get("agent_key") or self._agent_key
        stored_secret = state.get("secret_key")
        if stored_secret and _is_valid_secret_key(stored_secret):
            self._secret_key = stored_secret

    def _save_state(self) -> None:
        if not self._sandbox_id:
            return
        E2B_STATE_PATH.write_text(
            json.dumps(
                {
                    "sandbox_id": self._sandbox_id,
                    "agent_key": self._agent_key,
                    "secret_key": self._secret_key,
                }
            ),
            encoding="utf-8",
        )
        try:
            E2B_STATE_PATH.chmod(0o600)
        except OSError:
            pass

    def _clear_state(self) -> None:
        try:
            E2B_STATE_PATH.unlink()
        except OSError:
            pass

    # ─── sandbox lifecycle ───────────────────────────────────────────────────

    @property
    def agent_key(self) -> str:
        return self._agent_key

    def _envs(self) -> dict[str, str]:
        envs = {
            "OH_SESSION_API_KEYS_0": self._agent_key,
            "OH_SECRET_KEY": self._secret_key,
            "OH_PERSISTENCE_DIR": "/home/user/.openhands",
            "OH_CONVERSATION_RUNTIME": "local",
            "OPENHANDS_SUPPRESS_BANNER": "1",
        }
        for index, origin in enumerate(ALLOWED_ORIGINS):
            envs[f"OH_ALLOW_CORS_ORIGINS_{index}"] = origin
        return envs

    def _host(self, port: int) -> str:
        if self._sandbox is None:
            raise SandboxError("sandbox is not running")
        host = self._sandbox.get_host(port)
        if host.startswith("http://"):
            host = host[len("http://") :]
        elif host.startswith("https://"):
            host = host[len("https://") :]
        return host.rstrip("/")

    def _agent_url(self) -> str:
        return f"https://{self._host(E2B_AGENT_PORT)}"

    def _preview_url(self, port: int) -> str:
        return f"https://{self._host(port)}/"

    def _connect_existing(self) -> bool:
        if not self._sandbox_id:
            return False
        try:
            self._sandbox = Sandbox.connect(
                self._sandbox_id, timeout=E2B_SANDBOX_TIMEOUT
            )
            self._sandbox.set_timeout(E2B_SANDBOX_TIMEOUT)
            self._created_at = self._created_at or time.time()
            self._touch()
            self._ready = self._probe()
            if self._ready:
                self._error = None
            return True
        except Exception as error:  # noqa: BLE001 - stale sandbox is expected
            self._error = f"could not reconnect: {type(error).__name__}: {error}"
            self._sandbox = None
            self._sandbox_id = None
            self._ready = False
            self._clear_state()
            return False

    # ─── idle lifecycle ─────────────────────────────────────────────────────

    def _touch(self) -> None:
        self._last_activity_at = time.time()

    def _is_expired_locked(self) -> bool:
        if E2B_SESSION_TTL_SECONDS <= 0 or self._sandbox is None:
            return False
        last = self._last_activity_at or self._created_at
        return last is not None and time.time() - last >= E2B_SESSION_TTL_SECONDS

    def _expire_locked(self) -> None:
        if self._is_expired_locked():
            self._pause_locked()
            self._error = (
                "E2B session paused automatically after "
                f"{E2B_SESSION_TTL_SECONDS}s of inactivity; the next request "
                "resumes it with its conversations intact"
            )

    def _pause_locked(self) -> None:
        """Suspend the sandbox instead of destroying it.

        The agent server keeps its conversations on the sandbox filesystem, so a
        kill erases every thread. A paused sandbox keeps the disk (and memory)
        and `_connect_existing` resumes it through `Sandbox.connect` later; the
        sandbox id stays in the state file exactly for that.
        """
        sandbox = self._sandbox
        if sandbox is not None:
            try:
                sandbox.pause()
            except Exception:  # noqa: BLE001 - a busy guest can refuse; retry later
                pass
        self._sandbox = None
        self._ready = False
        self._llm_configured = False
        self._created_at = None
        self._last_activity_at = None
        self._save_state()

    def expire_if_idle(self) -> None:
        """Close a sandbox the user stopped using; called by a background loop."""
        with self._lock:
            self._expire_locked()

    def touch(self) -> None:
        """Record activity without forcing a sandbox boot."""
        with self._lock:
            if self._sandbox is not None:
                self._touch()

    def _spawn(self, lifecycle: Optional[dict[str, Any]] = None) -> Sandbox:
        kwargs: dict[str, Any] = {
            "template": E2B_TEMPLATE,
            "timeout": E2B_SANDBOX_TIMEOUT,
            "envs": self._envs(),
            # E2B projects created after 2026-10-30 default to private ingress.
            # The Browser panel iframes the preview URL without a token header,
            # so make ingress public; the agent server keeps its own session key.
            "network": {"allow_public_traffic": True},
        }
        if lifecycle is not None:
            kwargs["lifecycle"] = lifecycle
        return Sandbox.create(**kwargs)

    def _create(self) -> None:
        if not E2B_API_KEY:
            raise SandboxError("E2B_API_KEY is not configured")
        # E2B kills a sandbox when its timeout is reached unless it is told to
        # pause instead, and the agent server's conversation store lives in that
        # filesystem: a kill takes every thread with it. Pausing keeps the disk
        # and memory, and auto-resume wakes it on the next request.
        lifecycle = {"on_timeout": "pause", "auto_resume": True}
        try:
            try:
                self._sandbox = self._spawn(lifecycle)
            except TypeError:
                # SDK builds without lifecycle support would reject the kwarg;
                # a sandbox that may be killed later beats no sandbox at all.
                self._sandbox = self._spawn()
        except Exception as error:  # noqa: BLE001 - surface E2B's message
            self._error = f"could not create sandbox: {type(error).__name__}: {error}"
            raise SandboxError(self._error) from error

        self._sandbox_id = self._sandbox.sandbox_id
        self._created_at = time.time()
        self._touch()
        self._error = None
        self._save_state()
        self._ready = False
        self._llm_configured = False

    def _start_agent_server(self) -> None:
        if self._sandbox is None:
            raise SandboxError("sandbox is not running")
        script = f"""exec > /tmp/agent-server-boot.log 2>&1
set -e
echo "[exelyn] boot $(date -u +%FT%TZ)"
export PATH="$HOME/.local/bin:$PATH"
export DEBIAN_FRONTEND=noninteractive
sudo -n apt-get update -qq
sudo -n apt-get install -y -qq tmux
python3 -m pip install --user --quiet uv=={UV_VERSION}
"$HOME/.local/bin/uv" python install 3.12
echo "[exelyn] python ready"
nohup setsid "$HOME/.local/bin/uv" run --python 3.12 --with openhands-agent-server=={OPENHANDS_AGENT_SERVER_VERSION} --with openhands-sdk=={OPENHANDS_SDK_VERSION} agent-server --host 0.0.0.0 --port {E2B_AGENT_PORT} > /tmp/agent-server.log 2>&1 < /dev/null &
echo $! > /tmp/agent-server.pid
"""
        self._sandbox.commands.run(
            script,
            timeout=300,
        )

    def _probe(self) -> bool:
        if self._sandbox is None:
            return False
        try:
            response = httpx.get(f"{self._agent_url()}/server_info", timeout=5.0)
            return response.status_code == 200
        except httpx.HTTPError:
            return False

    def _wait_until_ready(self) -> None:
        deadline = time.monotonic() + E2B_BOOT_TIMEOUT
        while time.monotonic() < deadline:
            if self._probe():
                self._ready = True
                self._error = None
                return
            time.sleep(3)
        self._ready = False
        self._error = (
            "agent server did not answer /server_info within "
            f"{E2B_BOOT_TIMEOUT}s; log tail: {self._log_tail()}"
        )
        raise SandboxError(self._error)

    def _log_tail(self, lines: int = 80) -> str:
        if self._sandbox is None:
            return "sandbox is not running"
        try:
            result = self._sandbox.commands.run(
                "tail -n "
                f"{lines} /tmp/agent-server-boot.log /tmp/agent-server.log "
                "2>/dev/null || true",
                timeout=15,
            )
            return (result.stdout or result.stderr or "").strip()[-4000:]
        except Exception as error:  # noqa: BLE001 - log retrieval is best effort
            return f"{type(error).__name__}: {error}"

    def _configure_llm(self) -> None:
        """Point the agent server at the LLM proxy after a rebuild."""
        if self._llm_configured:
            return
        if not (LLM_PROXY_BASE_URL and LLM_PROXY_KEY):
            return
        headers = {"x-session-api-key": self._agent_key}
        try:
            current = httpx.get(
                f"{self._agent_url()}/api/profiles",
                headers=headers,
                timeout=10.0,
            )
            if current.status_code == 200:
                data = current.json()
                profile = next(
                    (
                        entry
                        for entry in data.get("profiles", [])
                        if entry.get("name") == "default"
                    ),
                    None,
                )
                if (
                    profile
                    and profile.get("base_url") == LLM_PROXY_BASE_URL
                    and profile.get("api_key_set")
                    and data.get("active_profile") == "default"
                ):
                    self._llm_configured = True
                    self._error = None
                    return
            llm = {
                "model": LLM_MODEL,
                "base_url": LLM_PROXY_BASE_URL,
                "api_key": LLM_PROXY_KEY,
                "timeout": 300,
                "num_retries": 5,
                "retry_min_wait": 8,
                "retry_max_wait": 64,
            }
            saved = httpx.post(
                f"{self._agent_url()}/api/profiles/default",
                headers=headers,
                json={"llm": llm},
                timeout=30.0,
            )
            if saved.status_code >= 400:
                self._error = (
                    "could not configure LLM profile: "
                    f"{saved.status_code} {saved.text[:200]}"
                )
                return
            activated = httpx.post(
                f"{self._agent_url()}/api/profiles/default/activate",
                headers=headers,
                json={},
                timeout=30.0,
            )
            if activated.status_code < 400:
                self._llm_configured = True
                self._error = None
        except Exception as error:  # noqa: BLE001 - keep the sandbox usable
            self._error = (
                f"could not configure LLM profile: "
                f"{type(error).__name__}: {error}"
            )

    def ensure(self) -> dict[str, Any]:
        """Return a ready sandbox, creating or reconnecting when needed."""
        with self._lock:
            self._expire_locked()
            if self._sandbox is not None and self._ready:
                try:
                    self._sandbox.set_timeout(E2B_SANDBOX_TIMEOUT)
                except Exception:  # noqa: BLE001 - the next probe decides
                    pass
                self._touch()
                self._configure_llm()
                return self.info()

            if self._connect_existing():
                if not self._ready:
                    self._start_agent_server()
                    self._wait_until_ready()
                self._configure_llm()
                return self.info()

            self._create()
            self._start_agent_server()
            self._wait_until_ready()
            self._touch()
            self._configure_llm()
            return self.info()

    def warmup(self) -> None:
        try:
            self.ensure()
        except Exception as error:  # noqa: BLE001 - status endpoint reports it
            self._error = f"{type(error).__name__}: {error}"
            self._ready = False

    def info(self) -> dict[str, Any]:
        if self._sandbox is None:
            return {
                "ready": False,
                "configured": bool(E2B_API_KEY),
                "mode": "e2b",
                "error": self._error,
            }
        now = time.time()
        expires_at = (
            (self._last_activity_at or now) + E2B_SESSION_TTL_SECONDS
            if E2B_SESSION_TTL_SECONDS > 0
            else None
        )
        return {
            "ready": self._ready,
            "configured": bool(E2B_API_KEY),
            "mode": "e2b",
            "sandbox_id": self._sandbox_id,
            "session_ttl_seconds": E2B_SESSION_TTL_SECONDS,
            "expires_at": expires_at,
            "expires_in_seconds": (
                max(0, int(expires_at - now)) if expires_at else None
            ),
            "agent_url": self._agent_url(),
            "preview_url": self._preview_url(E2B_PREVIEW_PORT),
            "agent_port": E2B_AGENT_PORT,
            "preview_port": E2B_PREVIEW_PORT,
            "error": self._error,
        }

    def preview_url(self, port: int) -> str:
        with self._lock:
            self.ensure()
            self._touch()
            return self._preview_url(port)

    def _stop_locked(self) -> None:
        # Explicit stop (DELETE /e2b/sandbox) really does destroy the sandbox,
        # conversations included; only idle expiry is allowed to pause.
        if self._sandbox is not None:
            try:
                self._sandbox.kill()
            except Exception:  # noqa: BLE001 - already gone is fine
                pass
        self._sandbox = None
        self._sandbox_id = None
        self._ready = False
        self._llm_configured = False
        self._error = None
        self._created_at = None
        self._last_activity_at = None
        self._clear_state()

    def stop(self) -> None:
        with self._lock:
            self._stop_locked()

    def log_tail(self) -> str:
        with self._lock:
            return self._log_tail()


MANAGER = SandboxManager()
