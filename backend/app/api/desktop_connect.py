"""Connecting the Windows desktop app and listing a user's connections."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_active_user
from app.database import get_db
from app.models.user import User
from app.services.client_ip import resolve_client_ip
from app.services.desktop_access import desktop_features, desktop_permitted, refusal_message
from app.services.desktop_settings import MINIMUM_SERVER_API_VERSION, load_desktop_settings
from app.services.desktop_tokens import (
    AUDIT_CONNECTED,
    AUDIT_DISCONNECTED,
    AUDIT_RESOURCE,
    REVOKED_BY_USER,
    DesktopTokenError,
    TokenPair,
    clean_device_name,
    create_auth_code,
    create_session,
    is_valid_challenge,
    list_sessions,
    redeem_auth_code,
    refresh_session,
    revoke_session,
    token_hash,
)
from app.services.extension_probe import effective_agent_models
from app.services.rate_limit import check_rate_limit, failure_limit_reached, record_failure
from app.services.security_audit import log_security_event

router = APIRouter(tags=["desktop"])

AUTHORIZE_LIMIT_PER_USER = 20
REFRESH_LIMIT_PER_TOKEN = 10
TOKEN_FAILURES_PER_IP = 60
TOKEN_REQUESTS_PER_IP = 1200

_STATE_RE = r"^[A-Za-z0-9_-]{16,128}$"
_ATTEMPT_RE = r"^[A-Za-z0-9_-]{16,128}$"
_DESKTOP_CONNECTED = "alpharouter://connected"
_TOKEN_HEADERS = {"Cache-Control": "no-store", "Pragma": "no-cache"}


def _refusal(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})


def _iso(value: Any) -> str | None:
    return value.isoformat() if value is not None else None


def _is_desktop_redirect(redirect_uri: str) -> bool:
    return redirect_uri == _DESKTOP_CONNECTED or redirect_uri.startswith("alpharouter://connected")


class AuthorizeIn(BaseModel):
    redirect_uri: str = Field(max_length=200)
    code_challenge: str = Field(max_length=128)
    code_challenge_method: str = Field(max_length=16)
    state: str = Field(pattern=_STATE_RE)
    deny: bool = False


@router.post("/api/desktop/authorize")
async def authorize_desktop(
    body: AuthorizeIn,
    user: User = Depends(require_active_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await check_rate_limit(f"desktop:authorize:{int(user.id)}", limit=AUTHORIZE_LIMIT_PER_USER)
    if not _is_desktop_redirect(body.redirect_uri):
        raise _refusal(400, "invalid_request", "That is not a valid desktop redirect.")
    if body.deny:
        return {"redirect_to": f"{body.redirect_uri}?{urlencode({'error': 'access_denied', 'state': body.state})}"}
    if body.code_challenge_method != "S256" or not is_valid_challenge(body.code_challenge):
        raise _refusal(400, "invalid_request", "The desktop app sent an unusable PKCE challenge.")
    if not await desktop_permitted(db, user):
        raise _refusal(403, "not_permitted", await refusal_message(db))
    code = await create_auth_code(user=user, redirect_uri=body.redirect_uri, code_challenge=body.code_challenge)
    return {"redirect_to": f"{body.redirect_uri}?{urlencode({'code': code, 'state': body.state})}"}


class TokenIn(BaseModel):
    grant_type: str = Field(max_length=32)
    code: str | None = Field(default=None, max_length=256)
    code_verifier: str | None = Field(default=None, max_length=256)
    redirect_uri: str | None = Field(default=None, max_length=200)
    device_name: str | None = Field(default=None, max_length=256)
    refresh_token: str | None = Field(default=None, max_length=256)
    attempt: str | None = Field(default=None, pattern=_ATTEMPT_RE)
    app_version: str | None = Field(default=None, max_length=32)


def _token_refusal(code: str, message: str) -> HTTPException:
    return HTTPException(status_code=400, detail={"code": code, "message": message}, headers=_TOKEN_HEADERS)


async def _exchange_code(db: AsyncSession, body: TokenIn, request: Request, ip: str | None) -> TokenPair:
    if not (body.code and body.code_verifier and body.redirect_uri):
        raise DesktopTokenError("invalid_request", "code, code_verifier and redirect_uri are required.")
    user = await redeem_auth_code(db, code=body.code, code_verifier=body.code_verifier, redirect_uri=body.redirect_uri)
    if not await desktop_permitted(db, user):
        raise DesktopTokenError("not_permitted", await refusal_message(db))
    pair = await create_session(
        db,
        user=user,
        device_name=body.device_name,
        user_agent=request.headers.get("user-agent"),
        ip=ip,
        app_version=body.app_version,
    )
    await log_security_event(
        db,
        actor=user,
        actor_ip=ip,
        action=AUDIT_CONNECTED,
        resource_type=AUDIT_RESOURCE,
        resource_id=pair.session_id,
        detail={"device_name": clean_device_name(body.device_name)},
    )
    return pair


async def _refresh(db: AsyncSession, body: TokenIn, ip: str | None) -> TokenPair:
    if not body.refresh_token:
        raise DesktopTokenError("invalid_request", "refresh_token is required.")
    await check_rate_limit(f"desktop:refresh:{token_hash(body.refresh_token)[:32]}", limit=REFRESH_LIMIT_PER_TOKEN)
    return await refresh_session(db, body.refresh_token, attempt=body.attempt, ip=ip, app_version=body.app_version)


@router.post("/api/desktop/token")
async def desktop_token(body: TokenIn, request: Request, db: AsyncSession = Depends(get_db)) -> JSONResponse:
    ip = resolve_client_ip(request)
    try:
        await check_rate_limit(f"desktop:token-requests:{ip or 'unknown'}", limit=TOKEN_REQUESTS_PER_IP)
    except HTTPException:
        raise HTTPException(
            status_code=429,
            detail="Too many requests from this address. Try again shortly.",
            headers=_TOKEN_HEADERS,
        ) from None
    failures = f"desktop:token-failures:{ip or 'unknown'}"
    window_full = await failure_limit_reached(failures, limit=TOKEN_FAILURES_PER_IP)
    try:
        if body.grant_type == "authorization_code":
            pair = await _exchange_code(db, body, request, ip)
        elif body.grant_type == "refresh_token":
            pair = await _refresh(db, body, ip)
        else:
            raise DesktopTokenError("invalid_request", "grant_type must be authorization_code or refresh_token.")
    except DesktopTokenError as exc:
        await record_failure(failures)
        if window_full:
            raise HTTPException(
                status_code=429,
                detail="Too many failed attempts from this address. Try again shortly.",
                headers=_TOKEN_HEADERS,
            ) from None
        raise _token_refusal(exc.code, exc.message) from None
    await db.commit()
    return JSONResponse(pair.as_response(), headers=_TOKEN_HEADERS)


@router.get("/api/desktop/me")
async def desktop_me(
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    settings = await load_desktop_settings(db)
    features = await desktop_features(db, user, settings)
    agent_models, agent_recommended = await effective_agent_models(
        db, list(settings.agent_models), settings.agent_recommended_model
    )
    policy = None
    if features["chat"]:
        policy = {
            "agent_models": list(agent_models),
            "agent_recommended_model": agent_recommended,
            "agent_max_steps": settings.agent_max_steps,
            "agent_max_minutes": settings.agent_max_minutes,
            "agent_default_mode": settings.agent_default_mode,
            "screenshot_max_side": settings.screenshot_max_side,
            "screenshots_kept": settings.screenshots_kept,
            "screenshot_after_action": settings.screenshot_after_action,
            "save_runs": settings.save_runs,
            "private_runs": settings.private_runs,
            "full_control": features["control"],
            "workspace_roots": list(settings.workspace_roots),
            "minimum_app_version": settings.minimum_app_version,
            "minimum_server_api_version": settings.minimum_server_api_version or MINIMUM_SERVER_API_VERSION,
        }
    session_id = getattr(request.state, "desktop_session_id", None)
    return {
        "permitted": await desktop_permitted(db, user),
        "features": features,
        "policy": policy,
        "session_id": session_id,
    }


@router.post("/api/desktop/revoke")
async def desktop_revoke(
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    session_id = getattr(request.state, "desktop_session_id", None)
    if not session_id:
        raise _refusal(400, "desktop_only", "Only the desktop app can revoke its own session this way.")
    await revoke_session(db, session_id, reason=REVOKED_BY_USER)
    await log_security_event(
        db,
        actor=user,
        actor_ip=resolve_client_ip(request),
        action=AUDIT_DISCONNECTED,
        resource_type=AUDIT_RESOURCE,
        resource_id=session_id,
        detail={},
    )
    await db.commit()
    return {"ok": True}


@router.get("/api/desktop/sessions")
async def my_desktop_sessions(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict:
    return {
        "items": [
            {
                "id": row.id,
                "device_name": row.device_name,
                "created_at": _iso(row.created_at),
                "last_used_at": _iso(row.last_used_at),
                "last_ip": row.last_ip,
                "app_version": row.app_version,
            }
            for row in await list_sessions(db, user)
        ]
    }


@router.delete("/api/desktop/sessions/{session_id}")
async def disconnect_desktop_session(
    session_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if not re.fullmatch(r"[0-9a-f-]{36}", session_id):
        raise HTTPException(status_code=404, detail="No such connected desktop.")
    if not await revoke_session(db, session_id, reason=REVOKED_BY_USER, user_id=int(user.id)):
        raise HTTPException(status_code=404, detail="No such connected desktop.")
    await log_security_event(
        db,
        actor=user,
        actor_ip=resolve_client_ip(request),
        action=AUDIT_DISCONNECTED,
        resource_type=AUDIT_RESOURCE,
        resource_id=session_id,
        detail={"where": "settings"},
    )
    await db.commit()
    return {"ok": True}