"""One person cannot make the background memory work spend without limit.

Extraction, summaries and recall indexing are charged to no one's budget, and
the deployment-wide caps default to "no limit". Importing a large chat export
again and again, or a chat that never ends, therefore drove the provider bill
with nothing to stop it. Each person now has a monthly cap for each of the
three by default; an administrator can raise it, or set 0 for no limit.
"""

from __future__ import annotations

import datetime as dt
import uuid

from app.models.cost_accounting import UsageOperation
from app.models.user import User
from app.services.memory_extraction_service import (
    extraction_spend_this_month,
    person_extraction_budget_exhausted,
)
from app.services.memory_settings_service import get_memory_settings, update_memory_settings


async def test_each_person_has_a_cap_by_default(db_session):
    settings = await get_memory_settings(db_session)
    assert settings["extract_person_monthly_budget_usd"] == 1.0
    assert settings["summary_person_monthly_budget_usd"] == 1.0
    assert settings["recall_person_monthly_budget_usd"] == 0.25


def _operation(user_id: int, cost: float, operation_type: str = "memory_extract") -> UsageOperation:
    return UsageOperation(
        id=str(uuid.uuid4()),
        user_id=user_id,
        operation_type=operation_type,
        source="memory",
        status="completed",
        accounting_status="settled",
        idempotency_key=str(uuid.uuid4()),
        total_cost_usd=cost,
        unpriced_event_count=0,
        started_at=dt.datetime.utcnow(),
    )


async def test_a_person_past_their_cap_is_extracted_no_further_and_others_are_not(db_session, user):
    other = User(username="other", email="other@test", hashed_password="x", auth_provider="local", is_active=True)
    db_session.add(other)
    await db_session.flush()
    db_session.add_all([_operation(user.id, 0.7), _operation(user.id, 0.4), _operation(other.id, 5.0)])
    await db_session.flush()

    assert round(await extraction_spend_this_month(db_session, user_id=user.id), 4) == 1.1
    exhausted, spent, cap = await person_extraction_budget_exhausted(db_session, user.id)
    assert exhausted and cap == 1.0 and round(spent, 4) == 1.1
    # Another person's spend and project extraction do not count against this person.
    db_session.add(_operation(user.id, 9.0, operation_type="project_memory_extract"))
    await db_session.flush()
    assert round(await extraction_spend_this_month(db_session, user_id=user.id), 4) == 1.1


async def test_zero_means_no_limit(db_session, user):
    await update_memory_settings(db_session, {"extract_person_monthly_budget_usd": 0})
    db_session.add(_operation(user.id, 50.0))
    await db_session.flush()
    exhausted, _spent, cap = await person_extraction_budget_exhausted(db_session, user.id)
    assert not exhausted and cap == 0.0
