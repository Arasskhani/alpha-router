"""Remove the browser extension and the desktop app: their tables, settings and access rules.

Revision ID: b5d7f9a1c3e5
Revises: a1b2c3d4e5f7
Create Date: 2026-12-18

Both clients were taken out of the product. What they left in the database
goes with them:

- the tables ``extension_sessions``, ``extension_events``,
  ``desktop_sessions`` and ``desktop_events`` (connected browsers and
  desktops, and the history of pages shared with models and agent steps);
- their settings in ``system_settings`` (``extension.*``, ``desktop.*``),
  the extension's signing key included;
- the Chat Tools access of their six tools and the Feature Access rules of
  the ``extension`` and ``desktop`` sections, after which the Feature Access
  check no longer admits those two values.

The data is gone for good; a backup taken before the upgrade still has it.
``downgrade`` brings the tables back empty, so older code can start again.
"""

from __future__ import annotations

import importlib.util
import json
from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa

from alembic import op

revision: str = "b5d7f9a1c3e5"
down_revision: str | None = "a1b2c3d4e5f7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLES = ("extension_events", "extension_sessions", "desktop_events", "desktop_sessions")
_TOOL_KEYS = (
    "browser_extension",
    "browser_agent",
    "browser_control",
    "desktop_app",
    "desktop_agent",
    "desktop_control",
)
_FEATURES = ("extension", "desktop")
_FEATURE_TABLE = "feature_access_rules"
_FEATURE_CHECK = "chk_feature_access_feature"


def _in(values: Sequence[str]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _drop_extension_channel(bind) -> None:
    """Take the ``extension`` channel out of every Guardrails rule that watches it."""
    rows = bind.execute(
        sa.text("SELECT id, channels_json FROM guardrail_rules WHERE channels_json LIKE '%extension%'")
    ).fetchall()
    for rule_id, raw in rows:
        try:
            channels = json.loads(raw or "[]")
        except ValueError:
            continue
        if not isinstance(channels, list) or "extension" not in channels:
            continue
        kept = [channel for channel in channels if channel != "extension"]
        bind.execute(
            sa.text("UPDATE guardrail_rules SET channels_json = :channels WHERE id = :id"),
            {"channels": json.dumps(kept), "id": rule_id},
        )


def upgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    for table in _TABLES:
        if table in tables:
            op.drop_table(table)

    if "system_settings" in tables:
        op.execute(
            sa.text("DELETE FROM system_settings WHERE key LIKE 'extension.%' OR key LIKE 'desktop.%'")
        )
    if "chat_tool_access_assignments" in tables:
        op.execute(sa.text(f"DELETE FROM chat_tool_access_assignments WHERE tool_key IN ({_in(_TOOL_KEYS)})"))
    if "chat_tool_policies" in tables:
        op.execute(sa.text(f"DELETE FROM chat_tool_policies WHERE tool_key IN ({_in(_TOOL_KEYS)})"))

    if "guardrail_rules" in tables:
        _drop_extension_channel(bind)

    op.execute(sa.text(f"DELETE FROM {_FEATURE_TABLE} WHERE feature IN ({_in(_FEATURES)})"))
    with op.batch_alter_table(_FEATURE_TABLE, schema=None) as batch_op:
        batch_op.drop_constraint(_FEATURE_CHECK, type_="check")
        batch_op.create_check_constraint(
            _FEATURE_CHECK, "feature IN ('chat', 'projects', 'api_keys', 'project_create')"
        )


def _run_upgrade_of(file_name: str) -> None:
    """Run the ``upgrade`` of an earlier revision file (each one is idempotent)."""
    path = Path(__file__).with_name(file_name)
    spec = importlib.util.spec_from_file_location(f"_alpharouter_revision_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {file_name}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.upgrade()


def downgrade() -> None:
    # The earlier revisions create the tables (and, for the desktop one, put
    # 'extension' and 'desktop' back into the Feature Access check).
    with op.batch_alter_table(_FEATURE_TABLE, schema=None) as batch_op:
        batch_op.drop_constraint(_FEATURE_CHECK, type_="check")
        batch_op.create_check_constraint(
            _FEATURE_CHECK, "feature IN ('chat', 'projects', 'api_keys', 'project_create', 'extension')"
        )
    _run_upgrade_of("c7e1a2b3d4f5_browser_extension.py")
    _run_upgrade_of("d1e2f3a4b5c6_extension_session_version.py")
    _run_upgrade_of("f2b3c4d5e6a7_desktop_client.py")
