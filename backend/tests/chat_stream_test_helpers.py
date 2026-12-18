"""Shared helpers for tests that drive a chat turn's stream against a scripted provider.

A scripted provider (``Provider``) answers each ``acompletion`` call with the
next reply it was given, built from ``_text``, ``_call`` and ``_finish``
chunks; ``_frames`` reads the SSE body back; ``_model``, ``_give_budget`` and
``_sign_in`` set up the catalog row, the budget and the browser session a turn
needs.
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass

from litellm.types.utils import ChatCompletionDeltaToolCall, Delta, Function, ModelResponseStream, StreamingChoices

from app.config import get_settings
from app.core.security import create_access_token
from app.models.budget import BudgetPlan, PlanAssignment
from app.models.connection import Connection
from app.models.model_catalog import AIModel
from app.services.secret_crypto import encrypt_secret

CSRF = "csrf-token"


def _chunk(delta: Delta, finish: str | None = None) -> ModelResponseStream:
    return ModelResponseStream(
        id="chatcmpl-test",
        model="gpt-a",
        choices=[StreamingChoices(index=0, delta=delta, finish_reason=finish)],
    )


def _text(content: str, finish: str | None = None) -> ModelResponseStream:
    return _chunk(Delta(content=content), finish)


def _call(
    index: int,
    *,
    call_id: str | None = None,
    name: str | None = None,
    arguments: str = "",
    finish: str | None = None,
) -> ModelResponseStream:
    """One piece of a streamed tool call: the first names it, the rest carry its arguments."""
    return _chunk(
        Delta(
            content=None,
            tool_calls=[
                ChatCompletionDeltaToolCall(
                    id=call_id,
                    type="function" if call_id else None,
                    index=index,
                    function=Function(name=name, arguments=arguments),
                )
            ],
        ),
        finish,
    )


def _finish(reason: str) -> ModelResponseStream:
    return _chunk(Delta(content=None), reason)


class _Stream:
    def __init__(self, chunks: list, *, fail: Exception | None = None) -> None:
        self._chunks = list(chunks)
        self._fail = fail

    def __aiter__(self):
        return self

    async def __anext__(self):
        if self._fail is not None:
            raise self._fail
        if not self._chunks:
            raise StopAsyncIteration
        return self._chunks.pop(0)

    async def aclose(self) -> None:
        return None


@dataclass
class _Later:
    """A reply the provider takes a while to give: a model that thinks."""

    value: object
    seconds: float


class Provider:
    """Answers each call with the next scripted reply, and keeps what each call asked for."""

    def __init__(self) -> None:
        self.replies: list = []
        self.calls: list[dict] = []

    def reply(self, *chunks, fail: Exception | None = None) -> Provider:
        self.replies.append(_Stream(list(chunks), fail=fail))
        return self

    async def __call__(self, **kwargs):
        self.calls.append(kwargs)
        reply = self.replies.pop(0)
        if isinstance(reply, _Later):
            await asyncio.sleep(reply.seconds)
            reply = reply.value
        # A whole reply (a call without streaming) may fail as the provider refuses it.
        if isinstance(reply, Exception):
            raise reply
        return reply


async def _model(db, external_id: str) -> AIModel:
    connection = Connection(
        name=f"c-{external_id}", provider_type="openai", api_key_encrypted=encrypt_secret("sk-x"), is_active=True
    )
    db.add(connection)
    await db.flush()
    row = AIModel(
        connection_id=connection.id,
        external_id=external_id,
        display_name=f"Model {external_id}",
        provider_type="openai",
        is_enabled=True,
        input_cost_per_1k=0.01,
        output_cost_per_1k=0.03,
    )
    db.add(row)
    await db.commit()
    return row


async def _give_budget(db, user) -> None:
    plan = BudgetPlan(name="test-plan", monthly_budget_usd=100)
    db.add(plan)
    await db.flush()
    db.add(PlanAssignment(user_id=user.id, plan_id=plan.id))
    await db.commit()


def _frames(raw: str) -> list:
    out: list = []
    for block in raw.split("\n\n"):
        block = block.strip()
        if block.startswith("data:"):
            data = block[5:].strip()
            out.append(data if data == "[DONE]" else json.loads(data))
    return out


def _sign_in(client, user) -> dict[str, str]:
    settings = get_settings()
    client.cookies.set(settings.session_cookie_name, create_access_token(user.username, "user"))
    client.cookies.set(settings.csrf_cookie_name, CSRF)
    return {settings.csrf_header_name: CSRF}
