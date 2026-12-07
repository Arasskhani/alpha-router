"""The shared secret the bundled TLS edge sends with every request it forwards.

The edge runs on the host network and reaches the app through the published
port, so Docker rewrites its source address to the bridge gateway. Trusting
that address alone was not enough to know a request came from the edge: on
Docker Desktop, rootless Docker or with the userland proxy, every client that
reaches port 8080 directly arrives from the same gateway address, and could
then send any ``X-Forwarded-For`` it liked - past the admin IP allowlist and
the per-IP limits on sign-in.

The app writes a random secret next to the edge's config, and the edge sets it
on every forwarded request (overwriting anything the client sent). A request
from the gateway counts as the edge only when it carries that secret.
"""

from __future__ import annotations

import hmac
import logging
import os
import secrets
import time
from pathlib import Path

from app.config import get_settings

LOGGER = logging.getLogger("app.services.edge_proxy_secret")

EDGE_SECRET_HEADER = "X-Alpharouter-Edge"
EDGE_SECRET_FILE = "edge-proxy-secret"
_SECRET_BYTES = 32
_CACHE_SECONDS = 30.0

_cached: tuple[float, str, str] | None = None


def _state_dir() -> Path:
    raw = (getattr(get_settings(), "tls_state_dir", "") or "").strip()
    return Path(raw) if raw else Path("/app/tls")


def _read(path: Path) -> str:
    try:
        value = path.read_text(encoding="ascii").strip()
    except (OSError, UnicodeDecodeError):
        return ""
    return value if len(value) >= 32 and value.isalnum() else ""


def edge_proxy_secret(*, create: bool = False) -> str:
    """The current secret, or "" when there is none (and ``create`` is false).

    Creation is race-free across workers and containers: the first writer wins
    through ``O_EXCL`` and everyone else reads what it wrote.
    """
    global _cached
    now = time.monotonic()
    path = _state_dir() / EDGE_SECRET_FILE
    if (
        _cached is not None
        and _cached[1] == str(path)
        and now - _cached[0] < _CACHE_SECONDS
        and (_cached[2] or not create)
    ):
        return _cached[2]
    value = _read(path)
    if not value and create:
        candidate = secrets.token_hex(_SECRET_BYTES)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            value = _read(path)
        except OSError as exc:
            LOGGER.warning("Could not create the TLS edge secret: %s", exc)
            value = ""
        else:
            with os.fdopen(fd, "w", encoding="ascii") as handle:
                handle.write(candidate + "\n")
                handle.flush()
                os.fsync(handle.fileno())
            value = candidate
    _cached = (now, str(path), value)
    return value


def request_carries_edge_secret(headers) -> bool:
    """Whether a request carries the edge's secret (constant-time compare)."""
    expected = edge_proxy_secret()
    if not expected:
        return False
    sent = headers.get(EDGE_SECRET_HEADER.lower()) or headers.get(EDGE_SECRET_HEADER) or ""
    return hmac.compare_digest(sent.strip().encode("ascii", "ignore"), expected.encode("ascii"))


_edge_state: tuple[float, str, bool] | None = None


def edge_enabled() -> bool:
    """Whether HTTPS through the bundled edge is switched on (desired-state.json)."""
    global _edge_state
    import json

    now = time.monotonic()
    root = str(_state_dir())
    if _edge_state is not None and _edge_state[1] == root and now - _edge_state[0] < 5.0:
        return _edge_state[2]
    try:
        data = json.loads((_state_dir() / "desired-state.json").read_text(encoding="utf-8"))
        enabled = bool(isinstance(data, dict) and data.get("enabled"))
    except (OSError, ValueError):
        enabled = False
    _edge_state = (now, root, enabled)
    return enabled


_applied_state: tuple[float, str, dict | None] | None = None


def edge_applied_state() -> dict | None:
    """desired-state.json when the edge has applied its current generation, else None.

    Until the edge reloads a config that carries the secret, its requests do not
    have it, so nothing may depend on the secret before this says so.
    """
    global _applied_state
    import json

    now = time.monotonic()
    root = str(_state_dir())
    if _applied_state is not None and _applied_state[1] == root and now - _applied_state[0] < 5.0:
        return _applied_state[2]
    state: dict | None = None
    try:
        desired = json.loads((_state_dir() / "desired-state.json").read_text(encoding="utf-8"))
        status = json.loads((_state_dir() / "apply-status.json").read_text(encoding="utf-8"))
        if (
            isinstance(desired, dict)
            and isinstance(status, dict)
            and desired.get("enabled")
            and status.get("ok")
            and int(status.get("generation") or 0) == int(desired.get("generation") or 0)
        ):
            state = desired
    except (OSError, ValueError, TypeError):
        state = None
    _applied_state = (now, root, state)
    return state


def reset_edge_secret_cache() -> None:
    global _cached, _edge_state, _applied_state
    _cached = None
    _edge_state = None
    _applied_state = None
