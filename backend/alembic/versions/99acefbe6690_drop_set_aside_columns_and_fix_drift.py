"""Drop columns left by a set-aside revision; make the web search price NOT NULL.

Revision ID: 99acefbe6690
Revises: b5d7f9a1c3e5
Create Date: 2026-12-18

Some databases were upgraded by a revision (``a9b8c7d6e5f4``) whose work was
later set aside and never committed: a split model/web budget and a routed
model id on request logs. Its file is gone, so nothing reads or writes these
columns any more, and they make ``alembic check`` report drift:

- ``budget_plans.monthly_web_search_budget_usd``, ``budget_plans.monthly_model_budget_usd``
- ``budget_reservations.budget_bucket`` (and its index)
- ``users.monthly_web_search_budget_usd``, ``users.web_search_budget_used_usd``,
  ``users.web_search_budget_reserved_usd``
- ``request_logs.resolved_model_id`` (and its index)

Each is dropped only where it exists; a database that never ran that revision
is left alone. Take a backup first if the values matter: ``downgrade`` does not
bring these columns back.

``connections.price_per_request_usd`` is declared NOT NULL with a default of
0 in the ORM, but the database allowed NULL. NULL is set to 0 and the column
gets the same constraint and default.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "99acefbe6690"
down_revision: str | None = "b5d7f9a1c3e5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# table -> [(column, index name or None)]
_SET_ASIDE: dict[str, list[tuple[str, str | None]]] = {
    "budget_plans": [
        ("monthly_web_search_budget_usd", None),
        ("monthly_model_budget_usd", None),
    ],
    "budget_reservations": [
        ("budget_bucket", "ix_budget_reservations_budget_bucket"),
    ],
    "users": [
        ("monthly_web_search_budget_usd", None),
        ("web_search_budget_used_usd", None),
        ("web_search_budget_reserved_usd", None),
    ],
    "request_logs": [
        ("resolved_model_id", "ix_request_logs_resolved_model_id"),
    ],
}


def _columns(inspector: sa.Inspector, table: str) -> set[str]:
    if table not in inspector.get_table_names():
        return set()
    return {column["name"] for column in inspector.get_columns(table)}


def _indexes(inspector: sa.Inspector, table: str) -> set[str]:
    if table not in inspector.get_table_names():
        return set()
    return {index["name"] for index in inspector.get_indexes(table) if index.get("name")}


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    for table, columns in _SET_ASIDE.items():
        present = _columns(inspector, table)
        indexes = _indexes(inspector, table)
        doomed = [spec for spec in columns if spec[0] in present]
        if not doomed:
            continue
        with op.batch_alter_table(table, schema=None) as batch_op:
            for name, index in doomed:
                if index and index in indexes:
                    batch_op.drop_index(index)
                batch_op.drop_column(name)

    if "price_per_request_usd" in _columns(inspector, "connections"):
        op.execute(sa.text("UPDATE connections SET price_per_request_usd = 0 WHERE price_per_request_usd IS NULL"))
        with op.batch_alter_table("connections", schema=None) as batch_op:
            batch_op.alter_column(
                "price_per_request_usd",
                existing_type=sa.Numeric(20, 12),
                nullable=False,
                server_default="0",
            )


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if "price_per_request_usd" in _columns(inspector, "connections"):
        with op.batch_alter_table("connections", schema=None) as batch_op:
            batch_op.alter_column(
                "price_per_request_usd",
                existing_type=sa.Numeric(20, 12),
                nullable=True,
                server_default=None,
            )
    # The set-aside columns are not put back: no committed revision created
    # them, and the code before this revision does not use them either.
