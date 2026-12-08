"""Administrator settings for the desktop app and its agent."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field, replace
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system import SystemSetting
from app.services.list_bounds import ADMIN_LIST_HARD_CAP

SETTINGS_KEY = "desktop.settings"
MINIMUM_SERVER_API_VERSION = "1.0.28"
MINIMUM_APP_VERSION_DEFAULT = "0.1.0"

DEFAULT_MAX_STEPS = 25
MIN_MAX_STEPS = 5
MAX_MAX_STEPS = 100
DEFAULT_MAX_MINUTES = 20
MIN_MAX_MINUTES = 1
MAX_MAX_MINUTES = 180
DEFAULT_SCREENSHOT_SIDE = 1280
MIN_SCREENSHOT_SIDE = 800
MAX_SCREENSHOT_SIDE = 1600
DEFAULT_SCREENSHOTS_KEPT = 3
AGENT_MODES = ("ask", "plan", "auto")
DEFAULT_AGENT_MODE = "plan"


@dataclass(frozen=True)
class DesktopSettings:
    enabled: bool = True
    full_control_enabled: bool = False
    agent_models: tuple[str, ...] = field(default_factory=tuple)
    agent_recommended_model: str | None = None
    agent_max_steps: int = DEFAULT_MAX_STEPS
    agent_max_minutes: int = DEFAULT_MAX_MINUTES
    agent_default_mode: str = DEFAULT_AGENT_MODE
    agent_auto_mode: bool = False
    agent_review_model: str | None = None
    screenshot_max_side: int = DEFAULT_SCREENSHOT_SIDE
    screenshots_kept: int = DEFAULT_SCREENSHOTS_KEPT
    screenshot_after_action: bool = True
    save_runs: bool = True
    private_runs: bool = True
    workspace_roots: tuple[str, ...] = field(default_factory=tuple)
    minimum_app_version: str = MINIMUM_APP_VERSION_DEFAULT
    minimum_server_api_version: str = MINIMUM_SERVER_API_VERSION
    stop_runs_before: int | None = None


class DesktopSettingsError(ValueError):
    pass


def _default() -> DesktopSettings:
    return DesktopSettings()


async def load_desktop_settings(db: AsyncSession) -> DesktopSettings:
    row = (
        await db.execute(select(SystemSetting).where(SystemSetting.key == SETTINGS_KEY))
    ).scalars().first()
    if row is None or not row.value:
        return _default()
    try:
        data = json.loads(row.value)
    except (TypeError, ValueError):
        return _default()
    if not isinstance(data, dict):
        return _default()
    return _from_dict(data)


def _from_dict(data: dict[str, Any]) -> DesktopSettings:
    base = _default()
    roots = data.get("workspace_roots")
    if isinstance(roots, list):
        roots_t = tuple(str(x).strip() for x in roots if str(x).strip())[:ADMIN_LIST_HARD_CAP]
    else:
        roots_t = base.workspace_roots
    models = data.get("agent_models")
    if isinstance(models, list):
        models_t = tuple(str(x) for x in models if str(x).strip())[:ADMIN_LIST_HARD_CAP]
    else:
        models_t = base.agent_models
    mode = str(data.get("agent_default_mode") or base.agent_default_mode)
    if mode not in AGENT_MODES:
        mode = base.agent_default_mode
    return replace(
        base,
        enabled=bool(data.get("enabled", base.enabled)),
        full_control_enabled=bool(data.get("full_control_enabled", base.full_control_enabled)),
        agent_models=models_t,
        agent_recommended_model=data.get("agent_recommended_model") or base.agent_recommended_model,
        agent_max_steps=int(data.get("agent_max_steps", base.agent_max_steps)),
        agent_max_minutes=int(data.get("agent_max_minutes", base.agent_max_minutes)),
        agent_default_mode=mode,
        agent_auto_mode=bool(data.get("agent_auto_mode", base.agent_auto_mode)),
        agent_review_model=data.get("agent_review_model") or base.agent_review_model,
        screenshot_max_side=int(data.get("screenshot_max_side", base.screenshot_max_side)),
        screenshots_kept=int(data.get("screenshots_kept", base.screenshots_kept)),
        screenshot_after_action=bool(data.get("screenshot_after_action", base.screenshot_after_action)),
        save_runs=bool(data.get("save_runs", base.save_runs)),
        private_runs=bool(data.get("private_runs", base.private_runs)),
        workspace_roots=roots_t,
        minimum_app_version=str(data.get("minimum_app_version") or base.minimum_app_version),
        minimum_server_api_version=str(
            data.get("minimum_server_api_version") or base.minimum_server_api_version
        ),
        stop_runs_before=data.get("stop_runs_before", base.stop_runs_before),
    )


async def save_desktop_settings(db: AsyncSession, settings: DesktopSettings) -> None:
    payload = json.dumps(asdict(settings))
    row = (
        await db.execute(select(SystemSetting).where(SystemSetting.key == SETTINGS_KEY))
    ).scalars().first()
    if row is None:
        db.add(SystemSetting(key=SETTINGS_KEY, value=payload))
    else:
        await db.execute(update(SystemSetting).where(SystemSetting.key == SETTINGS_KEY).values(value=payload))


def validated_update(current: DesktopSettings, patch: dict[str, Any]) -> DesktopSettings:
    settings = _from_dict({**asdict(current), **patch})
    if not (MIN_MAX_STEPS <= settings.agent_max_steps <= MAX_MAX_STEPS):
        raise DesktopSettingsError(f"agent_max_steps must be between {MIN_MAX_STEPS} and {MAX_MAX_STEPS}.")
    if not (MIN_MAX_MINUTES <= settings.agent_max_minutes <= MAX_MAX_MINUTES):
        raise DesktopSettingsError(f"agent_max_minutes must be between {MIN_MAX_MINUTES} and {MAX_MAX_MINUTES}.")
    if not (MIN_SCREENSHOT_SIDE <= settings.screenshot_max_side <= MAX_SCREENSHOT_SIDE):
        raise DesktopSettingsError("screenshot_max_side is out of range.")
    if settings.agent_auto_mode and not settings.agent_review_model:
        raise DesktopSettingsError("Auto mode needs a review model.")
    return settings