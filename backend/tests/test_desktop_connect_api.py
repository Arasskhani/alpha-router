"""Desktop connect API: authorize, token exchange, sessions."""

from __future__ import annotations

import hashlib
import base64
import secrets

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.desktop_tokens import ACCESS_TOKEN_PREFIX, pkce_challenge


def _verifier() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(32)[:43]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode("ascii")
    return verifier, challenge


@pytest.mark.asyncio
async def test_desktop_token_requires_grant():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post("/api/desktop/token", json={"grant_type": "nope"})
        assert resp.status_code == 400


@pytest.mark.skip(reason="needs authenticated client fixture")
@pytest.mark.asyncio
async def test_desktop_authorize_redirect_shape():
    verifier, challenge = _verifier()
    state = secrets.token_urlsafe(16)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/desktop/authorize",
            headers=client_headers,
            json={
                "redirect_uri": "alpharouter://connected",
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "state": state,
                "deny": False,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["redirect_to"].startswith("alpharouter://connected?")
        assert f"state={state}" in body["redirect_to"]


def test_pkce_challenge_matches():
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    assert pkce_challenge(verifier) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"