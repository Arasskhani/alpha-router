"""The desktop app: connected installations and what the desktop agent did.

``desktop_sessions`` holds one row per desktop the user connected. Token
handling mirrors the browser extension: opaque hashes, refresh rotation, and
``token_version`` ties sessions to sign-out everywhere.

``desktop_events`` is the audit trail for Admin Logs: desktop agent steps and
runs without storing screenshots or file contents.
"""

from __future__ import annotations

import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, Text

from app.database import Base

DEVICE_NAME_MAX_CHARS = 64
USER_AGENT_MAX_CHARS = 255
APP_VERSION_MAX_CHARS = 32


class DesktopSession(Base):
    """One desktop installation a user connected."""

    __tablename__ = "desktop_sessions"
    __table_args__ = (
        Index("ux_desktop_sessions_access_token", "access_token_hash", unique=True),
        Index("ux_desktop_sessions_refresh_token", "refresh_token_hash", unique=True),
        Index("ix_desktop_sessions_prior_refresh", "prior_refresh_token_hash"),
        Index("ix_desktop_sessions_user", "user_id"),
    )

    id = Column(String(36), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    device_name = Column(String(DEVICE_NAME_MAX_CHARS), nullable=False, default="")
    access_token_hash = Column(String(64), nullable=False)
    access_expires_at = Column(DateTime, nullable=False)
    refresh_token_hash = Column(String(64), nullable=False)
    prior_refresh_token_hash = Column(String(64), nullable=True)
    prior_refresh_valid_until = Column(DateTime, nullable=True)
    refresh_expires_at = Column(DateTime, nullable=False)
    absolute_expires_at = Column(DateTime, nullable=False)
    token_version = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    last_used_at = Column(DateTime, nullable=True)
    last_ip = Column(String(64), nullable=True)
    user_agent = Column(String(USER_AGENT_MAX_CHARS), nullable=True)
    app_version = Column(String(APP_VERSION_MAX_CHARS), nullable=True)
    revoked_at = Column(DateTime, nullable=True)
    revoked_reason = Column(String(32), nullable=True)


class DesktopEvent(Base):
    """A step or run of the desktop agent."""

    __tablename__ = "desktop_events"
    __table_args__ = (
        Index("ix_desktop_events_created_at", "created_at"),
        Index("ix_desktop_events_actor_time", "actor_user_id", "created_at"),
        Index("ix_desktop_events_session", "session_id"),
    )

    id = Column(Integer, primary_key=True)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    actor_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_username = Column(String(255), nullable=True)
    actor_ip = Column(String(64), nullable=True)
    session_id = Column(String(36), nullable=True)
    kind = Column(String(32), nullable=False)
    site = Column(String(255), nullable=True)
    action = Column(String(64), nullable=True)
    outcome = Column(String(16), nullable=True)
    detail_json = Column(Text, nullable=False, default="{}")
    detail_redacted_at = Column(DateTime, nullable=True)