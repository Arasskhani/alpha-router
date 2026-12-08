"""Map legacy budget_notice_level 70 to 50 after four-threshold warnings.

Revision ID: a1b2c3d4e5f7
Revises: f2b3c4d5e6a7
Create Date: 2026-12-08
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a1b2c3d4e5f7"
down_revision: str | None = "f2b3c4d5e6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(sa.text("UPDATE users SET budget_notice_level = 50 WHERE budget_notice_level = 70"))


def downgrade() -> None:
    op.execute(sa.text("UPDATE users SET budget_notice_level = 70 WHERE budget_notice_level = 50"))