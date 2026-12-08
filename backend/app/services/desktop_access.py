"""Who may use the desktop app and its agent: Chat Tools ACLs."""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.feature_access import FEATURE_DESKTOP
from app.models.user import User
from app.services.chat_tool_access_service import permitted_tool_keys
from app.services.desktop_settings import DesktopSettings, load_desktop_settings
from app.services.feature_access_service import feature_enabled
from app.services.resource_access_service import resolve_resource_access_subject

DESKTOP_TOOL = "desktop_app"
AGENT_TOOL = "desktop_agent"
CONTROL_TOOL = "desktop_control"
PRIVATE_MODE_TOOL = "private_mode"

SWITCHED_OFF = "Your administrator turned the desktop app off."
NOT_PERMITTED = "The desktop app is not enabled for your account."


async def permitted_desktop_tools(db: AsyncSession, user: User) -> frozenset[str]:
    if not user.is_active:
        return frozenset()
    subject = await resolve_resource_access_subject(db, user_id=int(user.id))
    return await permitted_tool_keys(db, subject, keys=[DESKTOP_TOOL, AGENT_TOOL, CONTROL_TOOL])


async def desktop_switched_off(db: AsyncSession) -> bool:
    return not (await load_desktop_settings(db)).enabled


async def refusal_message(db: AsyncSession) -> str:
    return SWITCHED_OFF if await desktop_switched_off(db) else NOT_PERMITTED


async def desktop_permitted(db: AsyncSession, user: User) -> bool:
    if await desktop_switched_off(db):
        return False
    if not await feature_enabled(db, user, FEATURE_DESKTOP):
        return False
    return DESKTOP_TOOL in await permitted_desktop_tools(db, user)


async def desktop_features(db: AsyncSession, user: User, settings: DesktopSettings) -> dict[str, bool]:
    if not user.is_active or not settings.enabled or not await feature_enabled(db, user, FEATURE_DESKTOP):
        allowed: frozenset[str] = frozenset()
    else:
        subject = await resolve_resource_access_subject(db, user_id=int(user.id))
        allowed = await permitted_tool_keys(
            db, subject, keys=[DESKTOP_TOOL, AGENT_TOOL, CONTROL_TOOL, PRIVATE_MODE_TOOL]
        )
    full_control_admin = settings.full_control_enabled
    return {
        "chat": DESKTOP_TOOL in allowed,
        "agent": AGENT_TOOL in allowed,
        "control": AGENT_TOOL in allowed and CONTROL_TOOL in allowed and full_control_admin,
        "private_mode": PRIVATE_MODE_TOOL in allowed,
    }