"""F6: an SSO login code is redeemed only by the browser that started the login.

Login CSRF: an attacker signs in with their own account, stops at
``/login?code=...`` and sends that link to a victim. Before, the victim's
browser exchanged it and was quietly signed in as the attacker.
"""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.responses import RedirectResponse

from app.api import auth as auth_api
from app.services import saml_state, sso_binding


def _request(cookies=None):
    request = MagicMock()
    request.headers = {"user-agent": "spec"}
    request.client = SimpleNamespace(host="198.51.100.9")
    request.cookies = cookies or {}
    request.url = SimpleNamespace(path="/api/auth/sso/exchange")
    return request


def _cookie_from(response) -> str:
    header = next(v for k, v in response.raw_headers if k == b"set-cookie" and v.startswith(b"alpha_router_sso_bind="))
    text = header.decode()
    assert "httponly" in text.lower()
    assert "path=/api/auth" in text.lower()
    assert "samesite=lax" in text.lower()
    return text.split(";", 1)[0].split("=", 1)[1]


def test_binding_is_kept_across_concurrent_logins():
    first = RedirectResponse("https://idp")
    digest1 = sso_binding.bind_browser(_request(), first)
    value = _cookie_from(first)
    second = RedirectResponse("https://idp")
    digest2 = sso_binding.bind_browser(_request({sso_binding.COOKIE_NAME: value}), second)
    assert digest1 == digest2
    assert _cookie_from(second) == value


def test_same_browser_needs_a_matching_cookie():
    value = "v" * 43
    payload = {"browser": sso_binding._digest(value)}
    assert sso_binding.same_browser(payload, _request({sso_binding.COOKIE_NAME: value}))
    assert not sso_binding.same_browser(payload, _request({sso_binding.COOKIE_NAME: "w" * 43}))
    assert not sso_binding.same_browser(payload, _request())
    assert not sso_binding.same_browser({"browser": None}, _request({sso_binding.COOKIE_NAME: value}))
    assert not sso_binding.same_browser({}, _request({sso_binding.COOKIE_NAME: value}))


@pytest.fixture
def recorded():
    with patch.object(auth_api, "record_auth_event", AsyncMock()) as mock:
        yield mock


async def test_a_code_from_another_browser_is_refused_and_recorded(recorded):
    payload = {"token": "attacker-jwt", "role": "user", "is_active": True, "browser": sso_binding._digest("a" * 43)}
    set_cookies = MagicMock()
    with (
        patch.object(auth_api, "consume_code", AsyncMock(return_value=payload)),
        patch.object(auth_api, "set_session_cookies", set_cookies),
    ):
        with pytest.raises(HTTPException) as exc:
            await auth_api._sso_exchange(
                auth_api.ExchangeRequest(code="x"), MagicMock(), _request({sso_binding.COOKIE_NAME: "v" * 43})
            )
        assert exc.value.status_code == 401
        # The victim had no binding cookie at all.
        with pytest.raises(HTTPException):
            await auth_api._sso_exchange(auth_api.ExchangeRequest(code="x"), MagicMock(), _request())
    set_cookies.assert_not_called()
    assert recorded.await_args.kwargs["reason_code"] == "sso_code_other_browser"


async def test_the_starting_browser_gets_its_session(recorded):
    value = "v" * 43
    payload = {"token": "jwt", "role": "user", "is_active": True, "browser": sso_binding._digest(value)}
    response = MagicMock()
    with (
        patch.object(auth_api, "consume_code", AsyncMock(return_value=payload)),
        patch.object(auth_api, "set_session_cookies") as set_cookies,
    ):
        out = await auth_api._sso_exchange(
            auth_api.ExchangeRequest(code="x"), response, _request({sso_binding.COOKIE_NAME: value})
        )
    set_cookies.assert_called_once()
    response.delete_cookie.assert_called_once_with(key=sso_binding.COOKIE_NAME, path=sso_binding.COOKIE_PATH)
    assert out.role == "user"


class _Redis:
    store: dict = {}

    async def set(self, key, value, ex=None, nx=False):
        self.store[key] = value
        return True

    async def get(self, key):
        return self.store.get(key)

    async def delete(self, key):
        return 1 if self.store.pop(key, None) is not None else 0


async def test_saml_request_carries_the_browser_digest_once(monkeypatch):
    _Redis.store = {}
    saml_state.set_client_factory(_Redis)
    monkeypatch.setattr(saml_state, "get_settings", lambda: SimpleNamespace(saml_request_ttl_seconds=600))
    try:
        await saml_state.remember_authn_request("_r1", browser="digest-1")
        await saml_state.remember_authn_request("_r2")
        assert await saml_state.take_authn_request("_r1") == "digest-1"
        assert await saml_state.take_authn_request("_r1") is None
        assert await saml_state.take_authn_request("_r2") == "1"
        assert await saml_state.take_authn_request(None) is None
    finally:
        saml_state.set_client_factory(None)


async def test_saml_login_sets_the_binding_and_records_it(monkeypatch):
    remembered = AsyncMock()
    with (
        patch.object(auth_api, "get_provider_config", AsyncMock(return_value={"enabled": True})),
        patch.object(auth_api, "login_redirect_url", return_value=("https://idp/sso", "_req")),
        patch.object(auth_api, "remember_authn_request", remembered),
        patch.object(auth_api, "_request_public_url", lambda request: "https://sp/api/auth/saml/login"),
    ):
        resp = await auth_api.saml_login(_request(), AsyncMock())
    value = _cookie_from(resp)
    assert remembered.await_args.kwargs["browser"] == sso_binding._digest(value)


async def test_oidc_login_sets_the_binding(monkeypatch):
    with (
        patch.object(
            auth_api,
            "get_provider_config",
            AsyncMock(return_value={"enabled": True, "client_id": "c", "issuer": "https://idp"}),
        ),
        patch.object(auth_api, "validate_issuer_url", lambda url: url),
        patch.object(auth_api, "build_authorize_url", return_value="https://idp/authorize"),
    ):
        resp = await auth_api.oidc_login(_request(), AsyncMock())
    assert _cookie_from(resp)
