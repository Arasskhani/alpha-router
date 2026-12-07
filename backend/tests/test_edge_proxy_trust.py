"""Only the bundled TLS edge may forward a client address through the Docker gateway.

The edge reaches the app through the published port, so its requests arrive from
the bridge gateway. Trusting that address alone also trusted every client that
reaches port 8080 directly where Docker routes them through the same gateway
(Docker Desktop, rootless Docker, the userland proxy): such a client could set
any X-Forwarded-For and pass the admin IP allowlist or the per-IP sign-in
limits. The edge now sends a secret it shares with the app, and once HTTPS is on
a request that went around the edge is redirected to HTTPS.
"""

from __future__ import annotations

import ipaddress
import json
from types import SimpleNamespace

import pytest
from starlette.requests import Request

from app.services import client_ip as client_ip_module
from app.services import direct_http_guard
from app.services import edge_proxy_secret as edge_module
from app.services.client_ip import gateway_trust_mode, resolve_client_ip
from app.services.edge_proxy_secret import EDGE_SECRET_HEADER, edge_proxy_secret

GATEWAY = "172.18.0.1"


def _scope(peer: str, headers: dict[str, str] | None = None, path: str = "/app/chat", query: bytes = b"") -> dict:
    return {
        "type": "http",
        "http_version": "1.1",
        "method": "GET",
        "path": path,
        "raw_path": path.encode(),
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "query_string": query,
        "client": (peer, 4321),
        "server": ("test", 8080),
        "scheme": "http",
    }


def _request(peer: str, headers: dict[str, str] | None = None) -> Request:
    return Request(_scope(peer, headers))


@pytest.fixture
def state(tmp_path, monkeypatch):
    """A TLS state dir, a gateway at 172.18.0.1 and settings the test can change."""
    settings = client_ip_module.get_settings()
    monkeypatch.setattr(settings, "tls_state_dir", str(tmp_path), raising=False)
    monkeypatch.setattr(settings, "trust_local_gateway_proxy", "auto", raising=False)
    monkeypatch.setattr(settings, "trusted_proxy_cidrs", "127.0.0.1/32,::1/128", raising=False)
    monkeypatch.setattr(settings, "http_direct_access", "redirect", raising=False)
    monkeypatch.setattr(settings, "frontend_url", "http://127.0.0.1:8080", raising=False)
    monkeypatch.setattr(client_ip_module, "local_gateway_networks", lambda: [ipaddress.ip_network(f"{GATEWAY}/32")])
    edge_module.reset_edge_secret_cache()
    yield SimpleNamespace(dir=tmp_path, settings=settings)
    edge_module.reset_edge_secret_cache()


def _edge(state, *, enabled=True, applied=True, generation=3, port=443):
    (state.dir / "desired-state.json").write_text(
        json.dumps({"enabled": enabled, "generation": generation, "https_port": port})
    )
    status_generation = generation if applied else generation - 1
    (state.dir / "apply-status.json").write_text(json.dumps({"generation": status_generation, "ok": True}))
    edge_module.reset_edge_secret_cache()


def test_the_secret_is_created_once_and_kept(state):
    first = edge_proxy_secret(create=True)
    edge_module.reset_edge_secret_cache()
    assert first and len(first) == 64
    assert edge_proxy_secret(create=True) == first
    assert oct((state.dir / "edge-proxy-secret").stat().st_mode & 0o777) == "0o600"


def test_a_gateway_request_with_the_edge_secret_is_forwarded(state):
    _edge(state)
    secret = edge_proxy_secret(create=True)
    ip = resolve_client_ip(
        _request(GATEWAY, {"X-Forwarded-For": "198.51.100.7", EDGE_SECRET_HEADER: secret}),
    )
    assert ip == "198.51.100.7"


@pytest.mark.parametrize("sent", [None, "", "wrong", "0" * 64])
def test_a_gateway_request_without_the_secret_is_taken_at_its_own_address(state, sent):
    _edge(state)
    edge_proxy_secret(create=True)
    headers = {"X-Forwarded-For": "127.0.0.2"}
    if sent is not None:
        headers[EDGE_SECRET_HEADER] = sent
    assert resolve_client_ip(_request(GATEWAY, headers)) == GATEWAY


def test_without_the_edge_auto_trusts_no_gateway_request(state):
    edge_proxy_secret(create=True)
    assert gateway_trust_mode() == "edge"
    assert resolve_client_ip(_request(GATEWAY, {"X-Forwarded-For": "10.9.9.9"})) == GATEWAY


def test_while_the_edge_reloads_its_requests_are_still_forwarded(state):
    # The first seconds after an upgrade: the edge still runs a config without the secret.
    _edge(state, applied=False)
    assert resolve_client_ip(_request(GATEWAY, {"X-Forwarded-For": "198.51.100.7"})) == "198.51.100.7"


def test_true_trusts_the_gateway_only_while_the_bundled_edge_is_off(state):
    state.settings.trust_local_gateway_proxy = "true"
    assert gateway_trust_mode() == "always"
    assert resolve_client_ip(_request(GATEWAY, {"X-Forwarded-For": "198.51.100.7"})) == "198.51.100.7"
    _edge(state)
    edge_proxy_secret(create=True)
    assert gateway_trust_mode() == "edge"
    assert resolve_client_ip(_request(GATEWAY, {"X-Forwarded-For": "198.51.100.7"})) == GATEWAY


@pytest.mark.parametrize("value", ["false", False, "0", "off"])
def test_false_never_trusts_the_gateway(state, value):
    state.settings.trust_local_gateway_proxy = value
    _edge(state)
    secret = edge_proxy_secret(create=True)
    assert gateway_trust_mode() == "never"
    request = _request(GATEWAY, {"X-Forwarded-For": "198.51.100.7", EDGE_SECRET_HEADER: secret})
    assert resolve_client_ip(request) == GATEWAY


def test_the_edge_config_sends_the_secret_and_an_old_config_is_rewritten(state, monkeypatch):
    from app.services.tls_edge_service import nginx_conf_matches, render_nginx_config

    monkeypatch.setattr("app.services.tls_edge_service.tls_state_dir", lambda: state.dir)
    conf = render_nginx_config(
        https_port=443, http_mode="redirect", hsts_enabled=False, has_chain=False, max_body_mb=40
    )
    secret = edge_proxy_secret()
    line = f'proxy_set_header {EDGE_SECRET_HEADER} "{secret}";'
    # Every location that proxies sets it, over anything the client sent.
    assert conf.count(line) == conf.count("proxy_pass http://")
    assert nginx_conf_matches(conf, max_body_mb=40)
    assert not nginx_conf_matches(conf.replace(line, ""), max_body_mb=40)


class TestDirectHttp:
    def test_a_client_going_around_the_edge_is_sent_to_https(self, state):
        _edge(state, port=8443)
        edge_proxy_secret(create=True)
        target = direct_http_guard.request_must_use_edge(
            _scope("192.168.1.20", {"Host": "router.corp:8080"}, path="/login", query=b"next=%2Fapp")
        )
        assert target == "https://router.corp:8443/login?next=%2Fapp"

    def test_frontend_url_wins_when_it_is_https(self, state):
        _edge(state)
        state.settings.frontend_url = "https://ai.corp.example/"
        target = direct_http_guard.request_must_use_edge(_scope("192.168.1.20", {"Host": "evil.example"}))
        assert target == "https://ai.corp.example/app/chat"

    def test_a_gateway_client_without_the_secret_is_redirected_too(self, state):
        _edge(state)
        edge_proxy_secret(create=True)
        assert direct_http_guard.request_must_use_edge(_scope(GATEWAY, {"Host": "h"})) == "https://h/app/chat"

    @pytest.mark.parametrize(
        ("peer", "path", "with_secret"),
        [
            (GATEWAY, "/app/chat", True),  # the edge itself
            ("127.0.0.1", "/app/chat", False),  # healthcheck, PDF renderer
            ("192.168.1.20", "/health", False),
            ("192.168.1.20", "/ready", False),
            ("192.168.1.20", "/metrics", False),
        ],
    )
    def test_what_still_reaches_the_app(self, state, peer, path, with_secret):
        _edge(state)
        secret = edge_proxy_secret(create=True)
        headers = {"Host": "h", **({EDGE_SECRET_HEADER: secret} if with_secret else {})}
        assert direct_http_guard.request_must_use_edge(_scope(peer, headers, path=path)) is None

    def test_a_listed_reverse_proxy_still_reaches_the_app(self, state):
        _edge(state)
        state.settings.trusted_proxy_cidrs = "127.0.0.1/32,10.0.0.0/8"
        assert direct_http_guard.request_must_use_edge(_scope("10.1.2.3", {"Host": "h"})) is None

    @pytest.mark.parametrize("edge", ["off", "not_applied", "allow"])
    def test_nothing_is_redirected_before_https_is_live_or_when_switched_off(self, state, edge):
        if edge == "off":
            _edge(state, enabled=False)
        elif edge == "not_applied":
            _edge(state, applied=False)
        else:
            _edge(state)
            state.settings.http_direct_access = "allow"
        assert direct_http_guard.request_must_use_edge(_scope("192.168.1.20", {"Host": "h"})) is None

    @pytest.mark.parametrize("host", ["", "a/b", "user@evil", "h h"])
    def test_an_unusable_host_is_served_rather_than_redirected_anywhere(self, state, host):
        _edge(state)
        assert direct_http_guard.request_must_use_edge(_scope("192.168.1.20", {"Host": host} if host else {})) is None

    async def test_the_middleware_answers_308(self, state):
        _edge(state)
        sent: list[dict] = []

        async def app(scope, receive, send):  # pragma: no cover - must not be reached
            raise AssertionError("served around the edge")

        async def receive():
            return {"type": "http.request", "body": b""}

        async def send(message):
            sent.append(message)

        middleware = direct_http_guard.DirectHttpGuardMiddleware(app)
        await middleware(_scope("192.168.1.20", {"Host": "h"}), receive, send)
        assert sent[0]["status"] == 308
        assert (b"location", b"https://h/app/chat") in sent[0]["headers"]
