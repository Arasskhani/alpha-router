"""Once HTTPS is on, nobody reaches the app around the TLS edge.

The app publishes plain HTTP on port 8080, by default on every interface
(``ALPHAROUTER_HTTP_BIND=0.0.0.0``), so a first install can be reached before a
certificate exists. After an administrator turns HTTPS on in Security Settings,
the documented next step is to bind 8080 to loopback - and until someone does,
every password, session cookie and chat could still travel in clear text to
port 8080, past the edge.

This middleware makes the app itself refuse that: while the edge serves HTTPS
(and has applied its current config), a request that did not come through it
is sent to the HTTPS address with a 308, which keeps the method and the body.
What still reaches the app directly:

* the edge itself, recognised by its secret (``edge_proxy_secret``);
* loopback, i.e. the container's own healthcheck and the PDF renderer;
* reverse proxies listed in ``TRUSTED_PROXY_CIDRS``;
* ``/health``, ``/ready`` and ``/metrics`` (``/metrics`` has its own bearer token).

``HTTP_DIRECT_ACCESS=allow`` turns it off.
"""

from __future__ import annotations

from urllib.parse import urlsplit

from starlette.datastructures import Headers
from starlette.responses import RedirectResponse

from app.config import get_settings
from app.services.client_ip import canonical_ip, ip_in_networks, parse_cidrs
from app.services.edge_proxy_secret import edge_applied_state, request_carries_edge_secret

EXEMPT_PATHS = frozenset({"/health", "/ready", "/metrics"})


def _https_base(state: dict, headers: Headers) -> str | None:
    frontend = (getattr(get_settings(), "frontend_url", "") or "").strip()
    if frontend.lower().startswith("https://"):
        parts = urlsplit(frontend)
        return f"https://{parts.netloc}"
    host = (headers.get("host") or "").strip()
    if not host:
        return None
    # Drop the port the client used for 8080; keep a bracketed IPv6 literal whole.
    if host.startswith("["):
        host = host.split("]", 1)[0] + "]"
    else:
        host = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
    if not host or any(ch in host for ch in "/\\@?# "):
        return None
    try:
        port = int(state.get("https_port") or 443)
    except (TypeError, ValueError):
        port = 443
    return f"https://{host}" if port == 443 else f"https://{host}:{port}"


def request_must_use_edge(scope) -> str | None:
    """The HTTPS URL to send this request to, or None when it may be served here."""
    if scope.get("type") != "http":
        return None
    settings = get_settings()
    if str(getattr(settings, "http_direct_access", "redirect")).strip().lower() == "allow":
        return None
    path = scope.get("path") or "/"
    if path in EXEMPT_PATHS:
        return None
    state = edge_applied_state()
    if state is None:
        return None
    client = scope.get("client")
    peer = canonical_ip(client[0] if client else None)
    if peer is None or peer.is_loopback:
        return None
    if ip_in_networks(peer, parse_cidrs(getattr(settings, "trusted_proxy_cidrs", "") or "")):
        return None
    headers = Headers(scope=scope)
    if request_carries_edge_secret(headers):
        return None
    base = _https_base(state, headers)
    if base is None:
        return None
    query = scope.get("query_string") or b""
    target = base + (scope.get("raw_path") or path.encode()).decode("latin-1")
    if query:
        target += "?" + query.decode("latin-1")
    return target


class DirectHttpGuardMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        target = request_must_use_edge(scope)
        if target is None:
            await self.app(scope, receive, send)
            return
        response = RedirectResponse(target, status_code=308, headers={"Cache-Control": "no-store"})
        await response(scope, receive, send)
