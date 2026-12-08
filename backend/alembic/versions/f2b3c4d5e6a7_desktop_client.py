"""Desktop app: connected installations and desktop agent audit trail.

Revision ID: f2b3c4d5e6a7
Revises: e1a3c5f7b9d2
Create Date: 2026-12-07
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f2b3c4d5e6a7"
down_revision: str | None = "e1a3c5f7b9d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_SESSIONS = "desktop_sessions"
_EVENTS = "desktop_events"


def _create_indexes(table: str, wanted: tuple[tuple[str, list[str], bool], ...]) -> None:
    existing = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}
    for name, columns, unique in wanted:
        if name not in existing:
            op.create_index(name, table, columns, unique=unique)


_TABLE = "feature_access_rules"
_CHECK = "chk_feature_access_feature"


def upgrade() -> None:
    with op.batch_alter_table(_TABLE, schema=None) as batch_op:
        batch_op.drop_constraint(_CHECK, type_="check")
        batch_op.create_check_constraint(
            _CHECK,
            "feature IN ('chat', 'projects', 'api_keys', 'project_create', 'extension', 'desktop')",
        )

    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if _SESSIONS not in tables:
        op.create_table(
            _SESSIONS,
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("device_name", sa.String(length=64), nullable=False),
            sa.Column("access_token_hash", sa.String(length=64), nullable=False),
            sa.Column("access_expires_at", sa.DateTime(), nullable=False),
            sa.Column("refresh_token_hash", sa.String(length=64), nullable=False),
            sa.Column("prior_refresh_token_hash", sa.String(length=64), nullable=True),
            sa.Column("prior_refresh_valid_until", sa.DateTime(), nullable=True),
            sa.Column("refresh_expires_at", sa.DateTime(), nullable=False),
            sa.Column("absolute_expires_at", sa.DateTime(), nullable=False),
            sa.Column("token_version", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("last_used_at", sa.DateTime(), nullable=True),
            sa.Column("last_ip", sa.String(length=64), nullable=True),
            sa.Column("user_agent", sa.String(length=255), nullable=True),
            sa.Column("app_version", sa.String(length=32), nullable=True),
            sa.Column("revoked_at", sa.DateTime(), nullable=True),
            sa.Column("revoked_reason", sa.String(length=32), nullable=True),
        )
    _create_indexes(
        _SESSIONS,
        (
            ("ux_desktop_sessions_access_token", ["access_token_hash"], True),
            ("ux_desktop_sessions_refresh_token", ["refresh_token_hash"], True),
            ("ix_desktop_sessions_prior_refresh", ["prior_refresh_token_hash"], False),
            ("ix_desktop_sessions_user", ["user_id"], False),
        ),
    )

    if _EVENTS not in tables:
        op.create_table(
            _EVENTS,
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("actor_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("actor_username", sa.String(length=255), nullable=True),
            sa.Column("actor_ip", sa.String(length=64), nullable=True),
            sa.Column("session_id", sa.String(length=36), nullable=True),
            sa.Column("kind", sa.String(length=32), nullable=False),
            sa.Column("site", sa.String(length=255), nullable=True),
            sa.Column("action", sa.String(length=64), nullable=True),
            sa.Column("outcome", sa.String(length=16), nullable=True),
            sa.Column("detail_json", sa.Text(), nullable=False),
            sa.Column("detail_redacted_at", sa.DateTime(), nullable=True),
        )
    _create_indexes(
        _EVENTS,
        (
            ("ix_desktop_events_created_at", ["created_at"], False),
            ("ix_desktop_events_actor_time", ["actor_user_id", "created_at"], False),
            ("ix_desktop_events_session", ["session_id"], False),
        ),
    )


def downgrade() -> None:
    op.execute(sa.text(f"DELETE FROM {_TABLE} WHERE feature = 'desktop'"))
    with op.batch_alter_table(_TABLE, schema=None) as batch_op:
        batch_op.drop_constraint(_CHECK, type_="check")
        batch_op.create_check_constraint(
            _CHECK,
            "feature IN ('chat', 'projects', 'api_keys', 'project_create', 'extension')",
        )

    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if _EVENTS in tables:
        op.drop_table(_EVENTS)
    if _SESSIONS in tables:
        op.drop_table(_SESSIONS)