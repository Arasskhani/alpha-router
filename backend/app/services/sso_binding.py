"""Ties an SSO login to the browser that started it (closes login CSRF).

Without this, the one-time code in ``/login?code=...`` could be redeemed by
any browser. An attacker who signs in with their own account and stops at
that redirect can send the link to a victim, whose browser then exchanges
it and is silently logged in as the attacker - everything the victim types
afterwards (chats, uploads, connected mail) lands in the attacker's account.

So ``/saml/login`` and ``/oidc/login`` give the browser a random value in an
httpOnly cookie, the identity provider's answer records a digest of it with
the code, and ``/sso/exchange`` only redeems the code in a browser that still
carries the same value. The cookie is SameSite=Lax and scoped to
``/api/auth``: the exchange is a same-origin POST, so it is always sent there.

The value is kept, not rotated, while it lives: two tabs signing in at once
share it, so neither breaks the other.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Any

from fastapi import Request
from fastapi.responses import Response

from app.branding import PRODUCT_SNAKE
from app.config import get_settings

COOKIE_NAME = f"{PRODUCT_SNAKE}_sso_bind"
COOKIE_PATH = "/api/auth"
#: Long enough for a slow identity provider page and a second factor there.
TTL_SECONDS = 900
#: The key the digest is stored under in a code's payload.
PAYLOAD_KEY = "browser"


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _cookie_value(request: Request) -> str | None:
    cookies = getattr(request, "cookies", None) or {}
    value = cookies.get(COOKIE_NAME) if hasattr(cookies, "get") else None
    if not isinstance(value, str) or not (20 <= len(value) <= 128):
        return None
    return value


def browser_digest(request: Request) -> str | None:
    """The digest of this browser's binding value, or None when it carries none."""
    value = _cookie_value(request)
    return _digest(value) if value else None


def bind_browser(request: Request, response: Response) -> str:
    """Give the browser a binding value (or keep its current one); return its digest."""
    value = _cookie_value(request) or secrets.token_urlsafe(32)
    response.set_cookie(
        key=COOKIE_NAME,
        value=value,
        max_age=TTL_SECONDS,
        path=COOKIE_PATH,
        httponly=True,
        secure=getattr(get_settings(), "environment", "development") == "production",
        samesite="lax",
    )
    return _digest(value)


def forget_browser(response: Response) -> None:
    response.delete_cookie(key=COOKIE_NAME, path=COOKIE_PATH)


def same_browser(payload: dict[str, Any], request: Request) -> bool:
    """True when the code was issued to the browser that is redeeming it."""
    expected = payload.get(PAYLOAD_KEY)
    actual = browser_digest(request)
    if not isinstance(expected, str) or not expected or not actual:
        return False
    return hmac.compare_digest(expected, actual)
