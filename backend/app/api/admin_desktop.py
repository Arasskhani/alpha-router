"""Admin settings for the desktop app."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_chat_tools, require_chat_tools_write
from app.database import get_db
from app.models.user import User
from app.services.client_ip import resolve_client_ip
from app.services.desktop_settings import (
    DEFAULT_MAX_MINUTES,
    DEFAULT_MAX_STEPS,
    DEFAULT_SCREENSHOT_SIDE,
    DEFAULT_SCREENSHOTS_KEPT,
    DesktopSettingsError,
    load_desktop_settings,
    save_desktop_settings,
    validated_update,
)
from app.services.desktop_tokens import revoke_all_sessions
from app.services.security_audit import log_security_event

router = APIRouter(prefix="/api/admin/desktop", tags=["admin-desktop"])

_BODY_LIST_CAP = 2_000


class DesktopSettingsIn(BaseModel):
    enabled: bool
    full_control_enabled: bool
    agent_models: list[str] = Field(default_factory=list, max_length=_BODY_LIST_CAP)
    agent_recommended_model: str | None = None
    agent_max_steps: int
    agent_max_minutes: int
    agent_default_mode: Literal["ask", "plan", "auto"]
    agent_auto_mode: bool
    agent_review_model: str | None = None
    screenshot_max_side: int
    screenshots_kept: int
    screenshot_after_action: bool
    save_runs: bool
    private_runs: bool
    workspace_roots: list[str] = Field(default_factory=list, max_length=_BODY_LIST_CAP)
    minimum_app_version: str = Field(max_length=32)


@router.get("/settings")
async def get_settings(db: AsyncSession = Depends(get_db), _: User = Depends(require_chat_tools)) -> dict:
    settings = await load_desktop_settings(db)
    from dataclasses import asdict

    return asdict(settings)


@router.put("/settings")
async def put_settings(
    body: DesktopSettingsIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_chat_tools_write),
) -> dict:
    current = await load_desktop_settings(db)
    try:
        updated = validated_update(current, body.model_dump())
    except DesktopSettingsError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    await save_desktop_settings(db, updated)
    await log_security_event(
        db,
        actor=admin,
        actor_ip=resolve_client_ip(request),
        action="desktop_settings_saved",
        resource_type="desktop_settings",
        resource_id="desktop_app",
        detail={},
    )
    await db.commit()
    from dataclasses import asdict

    return asdict(updated)


@router.post("/disconnect-all")
async def disconnect_all_desktops(
    request: Request,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_chat_tools_write),
) -> dict:
    ended = await revoke_all_sessions(db)
    await log_security_event(
        db,
        actor=admin,
        actor_ip=resolve_client_ip(request),
        action="desktop_disconnected_all",
        resource_type="desktop_settings",
        resource_id="desktop_app",
        detail={"sessions": ended},
    )
    await db.commit()
    return {"disconnected": ended}


@router.get("/defaults")
async def defaults(_: User = Depends(require_chat_tools)) -> dict:
    return {
        "agent_max_steps": DEFAULT_MAX_STEPS,
        "agent_max_minutes": DEFAULT_MAX_MINUTES,
        "screenshot_max_side": DEFAULT_SCREENSHOT_SIDE,
        "screenshots_kept": DEFAULT_SCREENSHOTS_KEPT,
    }