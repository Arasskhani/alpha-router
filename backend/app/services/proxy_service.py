"""
OpenAI-compatible proxy with async streaming, cancellation, and prompt caching.
Costs are taken from provider usage objects — never adjusted by Alpharouter.
"""

import asyncio
import contextlib
import datetime
import json
import logging
import time
import uuid
from collections.abc import AsyncGenerator, AsyncIterator, Sequence
from dataclasses import dataclass, field
from typing import Any

import anyio
import httpx
import litellm
from fastapi import HTTPException, Request
from litellm import acompletion, aembedding
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import effective_redis_url, get_settings
from app.core.constants import normalize_openrouter_base_url
from app.core.language_detect import detect_prompt_language
from app.database import AsyncSessionLocal
from app.models.chat import ChatSession
from app.models.model_catalog import AIModel
from app.models.user import User
from app.services.agent_chat_integration_service import (
    AgentRequestError,
    PreparedAgentTurn,
    parse_agent_request,
    prepare_agent_turn,
)
from app.services.agent_policy_service import AgentPolicyValidationError
from app.services.agent_routing_service import (
    AgentAccessDenied,
    AgentNotFound,
    AgentRoutingError,
)
from app.services.agent_runtime_service import (
    AgentCompletionReview,
    AgentModelUnavailable,
    AgentRuntimeDenied,
    AgentRuntimeError,
    AgentRuntimeUnavailable,
    finalize_agent_completion,
)
from app.services.agent_tool_registry_service import (
    ToolPolicyDenied,
    ToolRegistryError,
)
from app.services.budget_reservation_service import (
    bounded_hold_usd,
    extend_hold,
    reservation_hold_usd,
    reservation_key,
    reserve,
)
from app.services.chat_tool_access_service import assert_tools_permitted
from app.services.chat_tool_registry import requested_tool_keys
from app.services.chat_markers import MAIL_CONTEXT_META_KEY, MAIL_DRAFTS_META_KEY, WEB_SOURCES_META_KEY
from app.services.chat_tools_service import (
    parse_tools_config,
)
from app.services.chat_web_tools import ToolCall, WebToolLoop, flatten_tool_rounds
from app.services.guardrail_policy import ReplyRestorer, restore_text
from app.services.chat_turn_context import (
    NonGeneratingReply,
    _adaptive_openrouter_extra_body,
    agent_request_in_page_chat,
    build_turn_context,
)
from app.services.code_interpreter_capacity_service import (
    CapacityPermit,
    acquire_code_interpreter_turn,
    release_code_interpreter_turn,
    subject_for_api_key,
    subject_for_system,
    subject_for_user,
)
from app.services.code_interpreter_service import (
    DEFAULT_MAX_WORKSPACE_FILES,
    DEFAULT_MAX_WORKSPACE_TOTAL_BYTES,
    MAX_CODE_ITERATIONS,
    SandboxArtifact,
    SandboxExecutionResult,
    WorkspaceFiles,
    WorkspaceLimitError,
    code_interpreter_nudge_message,
    extract_last_python_block,
    hydrate_binary_workspace_files,
    hydrate_pptx_workspace_files,
    run_python_sandbox,
    workspace_files_from_messages,
)
from app.services.code_interpreter_turn import (
    CodeInterpreterLoop,
    describe_code_step,
    run_sandbox_until_stopped,
)
from app.services.failure_details import describe_failure, failure_message
from app.services.llm_providers import (
    litellm_model_for_provider,
    normalize_model_id,
    resolve_litellm_provider,
)
from app.services.model_resolution_service import (  # noqa: F401 -- re-exported for api.chat / api.gateway
    assert_model_supports_text_chat,
    resolve_model_and_key,
)
from app.services.model_tool_compatibility_service import (
    assert_code_interpreter_model_available,
    classify_failure_reason,
    is_auto_router_model_id,
    record_compatibility_result,
)
from app.services.private_mode_service import (
    PrivateModePersistenceError,
    resolve_private_mode,
)
from app.services.prompt_cache_service import apply_prompt_cache_breakpoints
from app.services.provider_http import build_provider_client
from app.services.provider_stream import (
    KEEP_ALIVE,
    NonStreamRetry,
    ProviderAttempt,
    chunks_kept_alive,
    count_completion_tokens,
    count_prompt_tokens,
    estimate_tokens,
    keep_alive_until,
)
from app.services.provider_utils import (  # noqa: F401 -- re-exported under the historical names
    _apply_litellm_provider_kwargs,
    _close_upstream_stream,
    _compute_token_cost_usd,
    _extract_non_stream_content,
    _extract_prompt_text,
    _format_provider_error,
    _merge_stream_usage,
    _sanitize_cost_usd,
    _serialize_stream_chunk,
    _should_retry_non_stream,
    _sse_delta_chunk,
    _sse_error_frame,
    _sse_message_frame,
    _usable_cost_per_1k,
    _usage_event_model_id,
    _usage_from_chunk,
    _usage_from_response,
    _usage_from_stream_wrapper,
    _usage_from_usage_obj,
)
from app.services.rate_limit import check_generation_rate_limit, generation_subject
from app.services.storage_service import media_public_url, store_generated_blob
from app.services.turn_settlement import (
    TurnIdentity,
    TurnOutcome,
    settle_turn,
)
from app.services.turn_settlement import (
    agent_citation_metadata as _agent_citation_metadata,
)
from app.services.usage_accounting_service import (
    PendingUsageEvent,
    capture_usage_event,
)
from app.services.usage_logging_service import (  # noqa: F401 -- re-exported for api.chat / api.gateway
    log_usage,
    reserve_auxiliary_llm_usage,
    settle_auxiliary_usage,
)

logger = logging.getLogger("app.services.proxy_service")

# Backward-compatible aliases for internal modules that import from proxy_service.
_litellm_model_for_provider = litellm_model_for_provider
_resolve_litellm_provider = resolve_litellm_provider

settings = get_settings()

#: How much new text to accumulate before re-pricing the turn in flight.
#: Re-pricing every chunk would run the tokenizer thousands of times per turn;
#: a few hundred characters catches an overrun while it is still small.
BUDGET_RECHECK_CHARS = 400


async def grow_hold_to_turn_cost(
    *,
    ai_model,
    provider_type: str | None,
    model: str,
    messages,
    prompt_tokens: int,
    completion_text: str,
    hold_usd: float,
    reservation_id: str | None,
) -> float | None:
    """The turn's hold once it covers what the turn has cost so far; None when the budget left cannot bear it.

    Budget is checked at admission, against a hold that is an estimate: for
    chat it is sized from ``max_tokens``, which reaches ``completion_kwargs``
    only on the agent path, so an ordinary turn asks the provider for an
    unbounded completion. Without a check while it runs, the overrun is charged
    in full and only the *next* request is refused. The catalog carries
    ``context_length`` and no ``max_output_tokens``, so there is no honest
    number to send instead; watching the running cost is the control that
    matches the problem.

    A reply that outgrows its hold is not over budget: the hold only guesses at
    the reply's length. So the hold is grown out of the budget left
    (``extend_hold``), and the turn is stopped only when that is not enough.
    The growth is claimed under the subject's row lock, so turns running at
    once for the same user or key share what is left instead of each counting
    all of it.

    ``prompt_tokens`` is counted once per turn by the caller: the prompt does
    not change while the reply streams, and counting a long conversation again
    at every check would stall the server.

    Returns ``hold_usd`` unchanged when anything is unknown - an unpriced
    model, a tokenizer that could not count, a budget that could not be read.
    A turn is never stopped on a guess; the next check tries again.

    ``completion_text`` includes the model's tool calls: the provider bills them
    as output.
    """

    if ai_model is None or prompt_tokens <= 0:
        return hold_usd
    completion_tokens = count_completion_tokens(provider_type=provider_type, model=model, text=completion_text)
    if not completion_tokens:
        return hold_usd
    running = _compute_token_cost_usd(
        ai_model,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        model_id=model,
        messages=messages,
        completion_text=completion_text,
        provider_type=provider_type,
    )
    if running <= hold_usd:
        return hold_usd
    try:
        return await extend_hold(reservation_id, running)
    except Exception:
        logger.exception("Could not grow the budget hold of a running chat turn; checking again later")
        return hold_usd


BUDGET_EXCEEDED_MESSAGE = (
    "This reply was stopped because it used up the budget you had left. "
    "The part already generated has been billed. Try a shorter request, or ask an administrator to raise your budget."
)

# An SSE comment: clients ignore it, but it keeps proxies and the browser from
# closing a stream on which the model is still thinking about its next step.
SSE_KEEP_ALIVE = b": keep-alive\n\n"

STREAM_SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


@dataclass
class ResolvedStreamContext:
    ai_model: AIModel | None
    api_key: str | None
    base_url: str
    provider_type: str
    model_id: str
    budget_reservation_id: str | None = None
    #: What the turn has claimed of its budget so far: its hold. A chat turn's
    #: completion length is not knowable in advance, so the stream watches its
    #: own running cost against this and, when the reply outgrows it, grows it
    #: out of the budget left (``extend_hold``), stopping the turn only when
    #: that is not enough. Without a check the turn could outgrow the budget,
    #: and the overspend would only be noticed by the *next* request. None when
    #: nothing bounds the turn.
    budget_hold_usd: float | None = None
    code_interpreter_workspace_files: WorkspaceFiles | None = None
    #: Why an attachment is missing from the workspace (too large, not this
    #: user's); surfaced to the model with the inventory.
    code_interpreter_workspace_notes: list[str] = field(default_factory=list)
    code_interpreter_capacity_permit: CapacityPermit | None = None
    agent_turn: PreparedAgentTurn | None = None


@dataclass(frozen=True)
class StoredCodeArtifact:
    asset_id: int
    name: str
    url: str


async def _persist_code_interpreter_artifacts(
    artifacts: tuple[SandboxArtifact, ...],
    *,
    user_id: int,
    username: str,
    chat_session_id: str,
    model_id: str,
    source_prompt: str,
) -> list[StoredCodeArtifact]:
    """Store validated sandbox output in the owner's existing Media library."""
    async with AsyncSessionLocal() as media_db:
        session = (
            await media_db.execute(
                select(ChatSession).where(
                    ChatSession.id == chat_session_id,
                    ChatSession.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if session is None:
            raise ValueError("Chat session is unavailable for artifact storage")

        stored: list[StoredCodeArtifact] = []
        for artifact in artifacts:
            asset = await store_generated_blob(
                media_db,
                user_id=user_id,
                username=username,
                kind="document",
                blob=artifact.content,
                mime=artifact.mime_type,
                source_model=model_id,
                source_prompt=source_prompt[:4000] or "Code interpreter output",
                chat_session_id=chat_session_id,
                file_name_hint=artifact.name,
                metadata={
                    "source": "code_interpreter",
                    "sha256": artifact.sha256,
                },
            )
            stored.append(
                StoredCodeArtifact(
                    asset_id=asset.id,
                    name=asset.file_name,
                    url=media_public_url(asset.id),
                )
            )
        await media_db.commit()
        return stored


def _artifact_links_markdown(artifacts: list[StoredCodeArtifact]) -> str:
    if not artifacts:
        return ""
    links = "\n".join(f"- [{item.name}]({item.url})" for item in artifacts)
    return f"\n\n---\n**Generated files:**\n{links}\n\n"


# Backward-compatible alias — keeps OpenRouter ``~`` alias IDs intact.
_normalize_model_id = normalize_model_id


def configure_litellm_cache() -> None:
    litellm.suppress_debug_info = True
    redis_url = effective_redis_url()
    if not redis_url:
        litellm.cache = litellm.Cache()
        return
    try:
        import redis  # noqa: F401

        litellm.cache = litellm.Cache(type="redis", url=redis_url)
    except Exception:  # noqa: BLE001 -- falls back to a safe default value
        litellm.cache = litellm.Cache()


async def _openrouter_generation_outcome(
    *,
    base_url: str,
    api_key: str,
    upstream_request_id: str | None,
) -> dict | None:
    request_id = (upstream_request_id or "").strip()
    if not request_id:
        return None
    base = normalize_openrouter_base_url(base_url)
    # Its own client (short lookup budget, closed with the loop) but the same
    # connection policy as every other provider call: a scalar httpx timeout
    # would set the connect budget to the lookup budget as well, so a stalled
    # handshake blocked each of the four attempts below for the full 20s.
    async with build_provider_client(read_timeout=get_settings().provider_lookup_timeout_seconds) as client:
        # The generation record becomes queryable a moment after the stream ends,
        # so a single fast retry is not enough to resolve the routed model.
        for delay in (0.0, 0.6, 1.2, 2.4):
            if delay:
                await asyncio.sleep(delay)
            try:
                response = await client.get(
                    f"{base}/generation",
                    params={"id": request_id},
                    headers={"Authorization": f"Bearer {api_key}"},
                )
                if response.status_code == 404:
                    continue
                response.raise_for_status()
                payload = response.json()
            except (httpx.HTTPError, ValueError):
                return None
            data = payload.get("data") if isinstance(payload, dict) else None
            if not isinstance(data, dict):
                return None
            return {
                "model": data.get("model"),
                "provider_name": data.get("provider_name"),
                "finish_reason": data.get("finish_reason"),
                "native_finish_reason": data.get("native_finish_reason"),
            }
    return None


async def _record_runtime_compatibility(
    *,
    ai_model: AIModel,
    external_model_id: str,
    success: bool,
    reason_code: str | None = None,
    detail: str | None = None,
    upstream_request_id: str | None = None,
    evidence: dict | None = None,
) -> None:
    connection_id = getattr(ai_model, "connection_id", None)
    if connection_id is None:
        return
    target = (external_model_id or ai_model.external_id).strip()
    if target.startswith("openrouter/"):
        target = target.removeprefix("openrouter/")
    if not target or is_auto_router_model_id(target):
        # Evidence keyed on a router alias cannot constrain routing and would
        # score the alias itself, so it is dropped instead of stored.
        return
    async with AsyncSessionLocal() as compatibility_db:
        catalog_model = (
            await compatibility_db.execute(
                select(AIModel).where(
                    AIModel.connection_id == int(connection_id),
                    AIModel.external_id == target,
                )
            )
        ).scalar_one_or_none()
        await record_compatibility_result(
            compatibility_db,
            connection_id=int(connection_id),
            external_model_id=target,
            model_id=catalog_model.id if catalog_model is not None else None,
            success=success,
            source="runtime",
            reason_code=reason_code,
            detail=detail,
            requested_model_id=ai_model.external_id,
            upstream_request_id=upstream_request_id,
            evidence=evidence,
        )
        await compatibility_db.commit()


"""Strong refs for fire-and-forget bookkeeping so tasks are not GC'd early."""
_background_compatibility_tasks: set[asyncio.Task] = set()


def _spawn_compatibility_task(coro) -> None:
    task = asyncio.create_task(coro)
    _background_compatibility_tasks.add(task)
    task.add_done_callback(_background_compatibility_tasks.discard)


async def _log_compatibility_task_errors(coro) -> None:
    try:
        await coro
    except Exception:
        logger.exception("Failed to record Code Interpreter compatibility result")


async def _record_code_interpreter_success(
    *,
    ai_model: AIModel,
    provider: str,
    base_url: str,
    api_key: str,
    event: PendingUsageEvent | None,
    observed_model_ids: set[str],
) -> None:
    """Credit the concrete model that ran the flow, not the router alias."""
    targets = {m for m in observed_model_ids if m and not is_auto_router_model_id(m)}
    if not targets:
        # OpenRouter streams the requested alias back, so the real model has to
        # be resolved before a router success can be credited to anything.
        target = _usage_event_model_id(event)
        if provider == "openrouter" and (not target or is_auto_router_model_id(target)):
            outcome = await _openrouter_generation_outcome(
                base_url=base_url,
                api_key=api_key,
                upstream_request_id=(event.usage.upstream_request_id if event is not None else None),
            )
            selected = outcome.get("model") if outcome else None
            if selected:
                target = str(selected)
        if not target or is_auto_router_model_id(target):
            target = ai_model.external_id
        targets = {target}
    for observed in targets:
        await _record_runtime_compatibility(
            ai_model=ai_model,
            external_model_id=observed,
            success=True,
            upstream_request_id=(event.usage.upstream_request_id if event is not None else None),
            evidence={"source_request_model": ai_model.external_id},
        )


async def _record_code_interpreter_failure(
    *,
    ai_model: AIModel,
    provider: str,
    base_url: str,
    api_key: str,
    event: PendingUsageEvent | None,
    detail: str,
    reason_code_override: str | None = None,
) -> str:
    target = _usage_event_model_id(event)
    evidence: dict | None = None
    upstream_id = event.usage.upstream_request_id if event is not None else None
    if provider == "openrouter" and (not target or is_auto_router_model_id(target)):
        evidence = await _openrouter_generation_outcome(
            base_url=base_url,
            api_key=api_key,
            upstream_request_id=upstream_id,
        )
        selected = evidence.get("model") if evidence else None
        if selected:
            target = str(selected)
    native_reason = str(evidence.get("native_finish_reason") or evidence.get("finish_reason") or "") if evidence else ""
    reason_code = reason_code_override or classify_failure_reason(f"{detail} {native_reason}")
    await _record_runtime_compatibility(
        ai_model=ai_model,
        external_model_id=target or ai_model.external_id,
        success=False,
        reason_code=reason_code,
        detail=(native_reason or detail)[:1000],
        upstream_request_id=upstream_id,
        evidence=evidence,
    )
    return reason_code


async def _code_interpreter_capacity_subject(
    db: AsyncSession,
    *,
    user_id: int | None,
    alpha_router_api_key_id: int | None,
    source: str | None,
) -> str:
    """Per-subject capacity is per *person*: an owner with several gateway keys
    used to get one share per key and could crowd out everyone else."""
    if alpha_router_api_key_id is not None:
        from app.models.api_key import AlphaRouterApiKey

        key = await db.get(AlphaRouterApiKey, alpha_router_api_key_id)
        owner_id = getattr(key, "owner_user_id", None)
        if owner_id is not None:
            return subject_for_user(int(owner_id))
        return subject_for_api_key(alpha_router_api_key_id)
    if user_id is not None:
        return subject_for_user(user_id)
    return subject_for_system(source or "gateway")


def _code_interpreter_capacity_lease_id(body: dict, subject: str) -> str | None:
    request_key = body.get("_idempotency_key") or body.get("assistant_client_message_id")
    if not request_key:
        return None
    return str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"alpharouter:code-interpreter:{subject}:{request_key}",
        )
    )


async def _apply_guardrails(
    db: AsyncSession,
    body: dict,
    *,
    resolved: tuple[AIModel, str, str | None, str | None],
    user_id: int | None,
    alpha_router_api_key_id: int | None,
    source: str | None,
    agent_turn: bool,
) -> tuple[AIModel, str, str | None, str | None]:
    """The administrator's Guardrails on what the client sent: mask, block (raises), or route to another model."""
    from app.services.guardrail_turn import guard_request

    ai_model = resolved[0]
    route_to = await guard_request(
        db,
        body,
        ai_model=ai_model,
        user_id=user_id,
        alpha_router_api_key_id=alpha_router_api_key_id,
        source=source,
        agent_turn=agent_turn,
    )
    if route_to is None:
        return resolved
    if route_to == ai_model.id:
        # Already where the administrator sends it: the person is still told.
        from app.services.guardrail_turn import add_notice, turn_state

        state = turn_state(body)
        pending = state.pop("route_notice", None)
        label = str(ai_model.display_name or ai_model.external_id or "")
        if pending:
            add_notice(state, "route", str(pending).replace("{model}", label or "another model"))
        return resolved
    # The administrator's choice: the person need not have that model, nor the key its connection.
    routed_model, routed_key, routed_base_url, routed_provider = await resolve_model_and_key(db, f"model::{route_to}")
    if not routed_model or not routed_key:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "guardrail_route_unavailable",
                "message": "Your organisation sends this request to a model that is not available now.",
            },
        )
    assert_model_supports_text_chat(routed_model)
    body["model"] = f"model::{route_to}"
    # Checked again for where it now goes; a second route is not taken.
    await guard_request(
        db,
        body,
        ai_model=routed_model,
        user_id=user_id,
        alpha_router_api_key_id=alpha_router_api_key_id,
        source=source,
        agent_turn=agent_turn,
        routed_from=route_to,
    )
    return routed_model, routed_key, routed_base_url, routed_provider


async def preflight_stream_chat(  # noqa: C901 -- Phase 4 split; complexity must not grow
    db: AsyncSession,
    body: dict,
    *,
    user_id: int | None,
    skip_budget: bool,
    alpha_router_api_key_id: int | None = None,
    operation: str = "chat",
    source: str | None = None,
    client_app: str | None = None,
) -> ResolvedStreamContext:
    """Validate budget/key/model while the request DB session is still open."""
    from app.services.api_key_connection_policy import allowed_connection_ids_for_key
    from app.services.api_key_model_policy import allowed_model_ids_for_key
    from app.services.chat_channel_guard import assert_session_allows_model_generation
    from app.services.model_access_service import (
        resolve_access_subject,
        user_can_access_model,
    )
    from app.services.resource_access_service import resolve_resource_access_subject

    await assert_session_allows_model_generation(db, str(body.get("chat_session_id") or "").strip() or None)

    # Before the model lookup and the budget hold, so a runaway client is turned
    # away cheaply. Chat completions and the OpenAI-compatible gateway both land
    # here, and neither had any limit: a leaked key was bounded only by the
    # monthly budget, which is discovered after the money is gone.
    if operation != "embedding":
        await check_generation_rate_limit(
            "chat",
            generation_subject(user_id=user_id, api_key_id=alpha_router_api_key_id),
            settings.generation_rate_limit_per_min,
        )

    agent_turn: PreparedAgentTurn | None = None
    try:
        private_mode = False
        if operation == "chat":
            private_mode = (
                await resolve_private_mode(
                    db,
                    body,
                    user_id=user_id,
                    source=source or "unknown",
                )
            ).effective
        agent_options = parse_agent_request(body) if operation == "chat" else None
        # A chat with an answer about a shared page runs no agent: a chosen one is
        # refused here, before it is planned, and Auto becomes a plain turn.
        agent_options = await agent_request_in_page_chat(db, body, agent_options, source=source)
        if agent_options is not None and not settings.agents_platform_enabled:
            raise HTTPException(status_code=400, detail="The Agent platform is not enabled on this installation")
        if agent_options is not None:
            agent_turn = await prepare_agent_turn(
                db,
                body=body,
                options=agent_options,
                user_id=user_id,
                alpha_router_api_key_id=alpha_router_api_key_id,
                source=source or "unknown",
                client_app=client_app,
                private_mode=private_mode,
            )
    except PrivateModePersistenceError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except AgentRequestError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (AgentAccessDenied, AgentNotFound) as exc:
        raise HTTPException(status_code=404, detail="Agent not available") from exc
    except (AgentRoutingError, ToolRegistryError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (AgentRuntimeDenied, ToolPolicyDenied) as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except (AgentModelUnavailable, AgentRuntimeUnavailable) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except AgentPolicyValidationError as exc:
        raise HTTPException(
            status_code=503,
            detail="Published Agent policy is invalid",
        ) from exc
    except AgentRuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if agent_turn is not None and agent_turn.plan.status != "ready":
        return ResolvedStreamContext(
            ai_model=None,
            api_key=None,
            base_url="",
            provider_type="",
            model_id="",
            agent_turn=agent_turn,
        )

    selected_model = (
        f"model::{agent_turn.plan.model.id}"
        if agent_turn is not None and agent_turn.plan.model is not None
        else body.get("model")
    )
    if agent_turn is not None:
        body["model"] = selected_model
        if agent_turn.plan.policies is not None:
            body["max_tokens"] = agent_turn.plan.policies.model.max_output_tokens
    allowed_connection_ids = await allowed_connection_ids_for_key(db, alpha_router_api_key_id)
    allowed_model_ids = await allowed_model_ids_for_key(db, alpha_router_api_key_id)
    ai_model, api_key, base_url, provider_type = await resolve_model_and_key(
        db,
        selected_model,
        allowed_connection_ids=allowed_connection_ids,
        allowed_model_ids=allowed_model_ids,
    )
    if not ai_model or not api_key:
        raise HTTPException(status_code=404, detail=f"Model not enabled: {selected_model}")
    assert_model_supports_text_chat(ai_model)
    subject = await resolve_access_subject(
        db,
        user_id=user_id,
        alpha_router_api_key_id=alpha_router_api_key_id,
        source=source,
    )
    if not await user_can_access_model(db, ai_model, subject):
        raise HTTPException(status_code=404, detail=f"Model not enabled: {selected_model}")
    if operation == "chat":
        ai_model, api_key, base_url, provider_type = await _apply_guardrails(
            db,
            body,
            resolved=(ai_model, api_key, base_url, provider_type),
            user_id=user_id,
            alpha_router_api_key_id=alpha_router_api_key_id,
            source=source,
            agent_turn=agent_turn is not None,
        )
    # Both ways into a chat turn - the browser and the Gateway - come through
    # here, so this is the one place a tool has to be checked. An agent turn
    # composes its own tool set below and is not the caller's to ask for.
    requested_tools = requested_tool_keys({} if agent_turn is not None else body)
    if requested_tools:
        # Only resolved when something was actually asked for: the ACL subject
        # costs two queries and most turns use no tool at all.
        await assert_tools_permitted(
            db,
            await resolve_resource_access_subject(
                db,
                user_id=user_id,
                alpha_router_api_key_id=alpha_router_api_key_id,
                source=source,
            ),
            requested_tools,
        )
    tools = parse_tools_config({} if agent_turn is not None else body)
    workspace_files: WorkspaceFiles | None = None
    workspace_notes: list[str] = []
    capacity_permit: CapacityPermit | None = None
    if tools.code_interpreter:
        await assert_code_interpreter_model_available(db, ai_model)
        from app.services.transfer_limits_service import get_transfer_limits

        transfer_limits = await get_transfer_limits(db)
        max_workspace_files = int(
            transfer_limits.get(
                "max_code_interpreter_workspace_files",
                transfer_limits.get(
                    "max_chat_attachments_count",
                    DEFAULT_MAX_WORKSPACE_FILES,
                ),
            )
        )
        max_workspace_bytes = int(
            transfer_limits.get(
                "max_code_interpreter_workspace_total_bytes",
                DEFAULT_MAX_WORKSPACE_TOTAL_BYTES,
            )
        )
        try:
            workspace_files = workspace_files_from_messages(
                list(body.get("messages") or []),
                max_files=max_workspace_files,
                max_total_bytes=max_workspace_bytes,
            )
        except WorkspaceLimitError as exc:
            raise HTTPException(status_code=413, detail=exc.api_detail()) from exc
        # Attachments without extracted text (a PSD, a ZIP) reach the sandbox as
        # bytes; reading them needs the user, so the Gateway path without one
        # keeps a text-only workspace.
        if user_id is not None:
            user = await db.get(User, user_id)
            if user is not None:
                messages = list(body.get("messages") or [])
                workspace_files, pptx_notes = await hydrate_pptx_workspace_files(
                    db,
                    user=user,
                    messages=messages,
                    files=workspace_files,
                    max_files=max_workspace_files,
                    max_total_bytes=max_workspace_bytes,
                )
                workspace_files, binary_notes = await hydrate_binary_workspace_files(
                    db,
                    user=user,
                    messages=messages,
                    files=workspace_files,
                    max_files=max_workspace_files,
                    max_total_bytes=max_workspace_bytes,
                )
                workspace_notes = pptx_notes + binary_notes
        capacity_subject = await _code_interpreter_capacity_subject(
            db,
            user_id=user_id,
            alpha_router_api_key_id=alpha_router_api_key_id,
            source=source,
        )
        capacity_permit = await acquire_code_interpreter_turn(
            capacity_subject,
            lease_id=_code_interpreter_capacity_lease_id(body, capacity_subject),
        )
    hold = None
    budget_hold_usd: float | None = None
    try:
        if alpha_router_api_key_id or (not skip_budget and user_id):
            estimate = await reservation_hold_usd(
                db,
                service_type="embedding" if operation == "embedding" else "llm",
                ai_model=ai_model,
                provider_type=provider_type or ai_model.provider_type,
                model_id=ai_model.external_id,
                body=body,
            )
            hold = await reserve(
                db,
                user_id=None if alpha_router_api_key_id else user_id,
                alpha_router_api_key_id=alpha_router_api_key_id,
                amount_usd=estimate,
                operation=operation,
                model_id=ai_model.external_id,
                idempotency_key=reservation_key(body, operation=operation),
                # Chat only: the reply length is unknown, so the hold assumes the
                # whole max_tokens budget and over-states a short answer. Embedding
                # is priced from a known input size, so it stays strict.
                cost_is_estimated=operation != "embedding",
            )
            budget_hold_usd = await bounded_hold_usd(db, hold)
    except BaseException:
        if capacity_permit is not None:
            await asyncio.shield(release_code_interpreter_turn(capacity_permit))
        raise
    return ResolvedStreamContext(
        ai_model=ai_model,
        api_key=api_key,
        base_url=base_url or "",
        provider_type=provider_type or ai_model.provider_type or "",
        model_id=litellm_model_for_provider(ai_model.external_id, provider_type or ai_model.provider_type),
        budget_reservation_id=hold.id if hold else None,
        budget_hold_usd=budget_hold_usd,
        code_interpreter_workspace_files=workspace_files,
        code_interpreter_workspace_notes=workspace_notes,
        code_interpreter_capacity_permit=capacity_permit,
        agent_turn=agent_turn,
    )


async def stream_chat(  # noqa: C901 -- Phase 4 split; complexity must not grow
    request: Request,
    body: dict,
    *,
    user_id: int | None,
    username: str,
    source: str,
    skip_budget: bool,
    client_app: str | None = None,
    alpha_router_api_key_id: int | None = None,
    user_api_key_id: int | None = None,
    resolved: ResolvedStreamContext | None = None,
) -> AsyncIterator[bytes]:
    prompt_lang = detect_prompt_language(_extract_prompt_text(list(body.get("messages", []))))
    success = True
    error_message = None

    async with AsyncSessionLocal() as db:
        if resolved is None:
            resolved = await preflight_stream_chat(
                db,
                body,
                user_id=user_id,
                skip_budget=skip_budget,
                alpha_router_api_key_id=alpha_router_api_key_id,
                source=source,
                client_app=client_app,
            )
            try:
                await db.commit()
            except BaseException:
                permit = getattr(resolved, "code_interpreter_capacity_permit", None)
                if permit is not None:
                    await release_code_interpreter_turn(permit)
                raise

        ctx = await build_turn_context(
            db,
            body,
            resolved,
            user_id=user_id,
            username=username,
            source=source,
            skip_budget=skip_budget,
            alpha_router_api_key_id=alpha_router_api_key_id,
        )
        if isinstance(ctx, NonGeneratingReply):
            for frame in ctx.frames:
                yield frame
            return
        # The streaming loop below still works on plain locals; they are the
        # context's fields under their historical names.
        messages = ctx.messages
        current_messages = ctx.current_messages
        completion_kwargs = ctx.completion_kwargs
        tools = ctx.tools
        ai_model = ctx.ai_model
        api_key = ctx.api_key
        base_url = ctx.base_url
        provider_type = ctx.provider_type
        provider = ctx.provider
        model = ctx.model
        workspace_files = ctx.workspace_files
        lease = ctx.lease
        capacity_lost = lease.lost
        capacity_permit = lease.permit
        capacity_heartbeat_task = lease.heartbeat_task
        stream_reservation_id = lease.stream_reservation_id
        persister = ctx.persister
        agent_turn = ctx.agent_turn
        agent_resource_subject = ctx.agent_resource_subject
        project_id_for_billing = ctx.project_id_for_billing
        project_memory_project_id = ctx.project_memory_project_id
        injected_memory_ids = ctx.injected_memory_ids
        injected_project_memory_ids = ctx.injected_project_memory_ids
        budget_hold_usd = ctx.budget_hold_usd
        #: Web Search / Web Fetch called by the model itself: their calls are run here and never reach the client.
        web_tools = ctx.web_tools
        #: The answer was marked as built from email content (``mailContext``), once.
        mail_context_marked = False
        #: Guardrails: the values masked before sending, given back in the reply as it streams.
        guardrail_restorer = ReplyRestorer(ctx.guardrail_values) if ctx.guardrail_values else None
        if ctx.guardrail_notices and source == "alpha_router_chat":
            # What the administrator's rules did to the request, before the first word of the answer.
            yield _sse_alpha_router_frame({"guardrail": {"notices": list(ctx.guardrail_notices)}})

        prompt_tokens = completion_tokens = cached_tokens = 0
        total_cost = 0.0
        collected_content = ""
        #: Chunks of the provider's stream passed on to the client: a turn with tools is tried again only before any.
        sent_chunks = 0
        usage_events: list[PendingUsageEvent] = []
        generation_start = time.perf_counter()
        stream_end_at: float | None = None
        attempt: ProviderAttempt | None = None
        #: The attempt's chunks, kept alive while the model thinks: closed in the finalizer, whatever ended the turn.
        live_chunks: AsyncGenerator[Any, None] | None = None

        def _absorb(
            done: ProviderAttempt,
            *,
            status: str,
            error_message: str | None,
            completion: str | None,
            track_model: bool = False,
        ) -> None:
            """Book one provider attempt into the turn totals and the ledger events."""
            nonlocal prompt_tokens, completion_tokens, cached_tokens
            usage_events.append(
                done.usage_event(
                    attempt_index=len(usage_events),
                    status=status,
                    error_message=error_message,
                    completion=completion,
                )
            )
            if track_model:
                observed = _usage_event_model_id(usage_events[-1])
                if observed and not is_auto_router_model_id(observed):
                    code_loop.observed_compatibility_models.add(observed)
            prompt_tokens += done.prompt_tokens
            completion_tokens += done.completion_tokens
            cached_tokens += done.cached_tokens

        def _compute_cost() -> None:
            nonlocal total_cost, prompt_tokens, completion_tokens
            if usage_events:
                total_cost = sum(
                    float(event.quote.final_cost_usd)
                    for event in usage_events
                    if event.quote.final_cost_usd is not None
                )
                return
            msgs_for_count = completion_kwargs.get("messages", messages)
            if prompt_tokens == 0 and collected_content:
                est_prompt, est_completion = estimate_tokens(
                    provider_type=provider_type, model=model, messages=msgs_for_count, completion_text=collected_content
                )
                if est_prompt:
                    prompt_tokens, completion_tokens = est_prompt, est_completion
            total_cost = _compute_token_cost_usd(
                ai_model,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                model_id=model,
                messages=msgs_for_count,
                completion_text=collected_content,
                provider_type=provider_type,
            )

        def _book_retry_cut_short(retry: NonStreamRetry) -> None:
            """Book a whole-reply retry the client left before it answered: cancelled, never a success."""
            usage_events.append(
                retry.usage_event(
                    attempt_index=len(usage_events), status="cancelled", error_message="Request cancelled"
                )
            )

        def _absorb_cut_short(error_message: str) -> None:
            """Book the attempt in flight, if any, when the reply is cut short, billing what it streamed.

            Called from the cancellation handlers below, so it stays
            synchronous: nothing may be awaited before they re-raise, and the
            shielded settlement in ``finally`` reads what this books.
            """
            nonlocal attempt
            if attempt is None:
                return
            _absorb(attempt, status="cancelled", error_message=error_message, completion=_finish_cut_short(attempt))
            attempt = None
            _compute_cost()

        was_cancelled = False
        error_code: str | None = None
        http_status: int | None = None
        agent_review: AgentCompletionReview | None = None
        agent_output_displayed = False
        # Sticky for the whole request: once the user presses Stop (or the client
        # goes away), later Code Interpreter iterations must not resume work.
        client_disconnected = False
        budget_exceeded = False
        # Re-pricing every chunk would run the tokenizer thousands of times per
        # turn. Every few hundred characters is often enough to catch an overrun
        # while it is still small, and costs almost nothing.
        budget_checked_at_len = 0

        #: The prompt's tokens, counted at the first check and kept for the request in flight.
        prompt_count: int | None = None
        #: With web tools, each round asks again with the whole chat and what the tools returned: the
        #: earlier rounds' prompts, their tool calls, and the messages the next round sends.
        earlier_prompt_tokens = 0
        web_calls_text = ""
        budget_messages = messages

        async def _hold_covering(text: str, hold_usd: float) -> float | None:
            """The hold, grown if the reply outgrew it; None when the budget left cannot bear the reply.

            ``text`` is the reply so far; the tool calls of the attempt in flight count as well.
            """
            nonlocal prompt_count
            if prompt_count is None:
                prompt_count = count_prompt_tokens(
                    provider_type=provider_type,
                    model=model,
                    messages=budget_messages,
                    tools=completion_kwargs.get("tools"),
                )
            if web_calls_text:
                text = f"{text}\n{web_calls_text}"
            if attempt is not None and attempt.tool_call_chars:
                text = f"{text}\n{attempt.tool_call_text}"
            return await grow_hold_to_turn_cost(
                ai_model=ai_model,
                provider_type=provider_type,
                model=model,
                messages=budget_messages,
                prompt_tokens=earlier_prompt_tokens + prompt_count if prompt_count else 0,
                completion_text=text,
                hold_usd=hold_usd,
                reservation_id=stream_reservation_id,
            )

        async def _client_stopped() -> bool:
            """Checkpoint used outside the chunk loop (around sandbox execution)."""
            nonlocal client_disconnected
            if capacity_lost.is_set():
                client_disconnected = True
                return True
            if client_disconnected:
                return True
            try:
                if await request.is_disconnected():
                    client_disconnected = True
                    return True
            except Exception:  # noqa: BLE001 -- a broken transport counts as still connected until the next chunk
                pass
            if persister:
                try:
                    if await persister.is_cancel_requested(force=True):
                        client_disconnected = True
                        return True
                except Exception:  # noqa: BLE001 -- the cancel flag is advisory; the chunk loop re-checks it
                    pass
            return False

        async def _persist_content(text: str) -> None:
            if not persister:
                return
            try:
                await persister.on_content(text)
            except Exception:  # noqa: BLE001 -- session is rolled back and the caller continues without the write
                await db.rollback()
                persister.reset_persist_state()

        async def _review_agent_output() -> None:
            """Post-generation Agent review: rewrite collected_content, persist, mark displayed."""
            nonlocal agent_review, collected_content, agent_output_displayed
            if agent_turn is None:
                return
            if agent_resource_subject is None:
                raise AgentRuntimeUnavailable("Agent authorization context is unavailable")
            agent_review = await finalize_agent_completion(
                plan=agent_turn.plan,
                output_text=collected_content,
                resource_subject=agent_resource_subject,
            )
            reviewed = agent_review.display_text if agent_review.status == "ready" else agent_review.safe_response
            collected_content = reviewed or "This Agent response could not be displayed safely."
            if persister:
                persister.set_completion_metadata(
                    {
                        "agentStatus": ("succeeded" if agent_review.status == "ready" else "blocked"),
                        "completionReasonCode": agent_review.reason_code,
                        "citations": _agent_citation_metadata(agent_turn, agent_review),
                    }
                )
                await _persist_content(collected_content)
            agent_output_displayed = True

        async def _record_ci_failure(event, detail: str, **kwargs) -> None:
            try:
                await _record_code_interpreter_failure(
                    ai_model=ai_model,
                    provider=provider,
                    base_url=base_url,
                    api_key=api_key,
                    event=event,
                    detail=detail,
                    **kwargs,
                )
            except Exception:
                logger.exception("Failed to record Code Interpreter compatibility failure")

        code_loop = CodeInterpreterLoop(max_iterations=MAX_CODE_ITERATIONS)
        try:
            while not client_disconnected:
                attempt = ProviderAttempt(
                    ai_model=ai_model,
                    provider_type=provider_type,
                    model=model,
                    completion_kwargs=completion_kwargs,
                    completion_fn=acompletion,
                )
                # Release the request session's connection before waiting on
                # the provider. Only persisted chats commit via
                # persister.prepare(); gateway, API-key and Private Mode turns
                # otherwise keep the transaction opened by the session lookups
                # above -- and with it one pooled connection and one PgBouncer
                # server slot -- for the whole stream (minutes). ~32 concurrent
                # gateway streams per worker then exhaust the pool.
                await _end_request_transaction(db)
                # A browser agent step (the only turn with function tools) may think a minute before its first token:
                # the connection is kept alive meanwhile, so no proxy on the way closes it for being silent.
                chunks = live_chunks = chunks_kept_alive(attempt, keep_alive=bool(completion_kwargs.get("tools")))
                async for chunk in chunks:
                    if chunk is KEEP_ALIVE:
                        if await _client_stopped():
                            # Nobody waits for this step any more: the wait for its first chunk is called off.
                            await chunks.aclose()
                            await attempt.close()
                            break
                        yield SSE_KEEP_ALIVE
                        continue
                    stream_end_at = time.perf_counter()
                    if capacity_lost.is_set():
                        client_disconnected = True
                    if not client_disconnected and await request.is_disconnected():
                        client_disconnected = True
                    if not client_disconnected and persister:
                        if persister.peek_cancel_requested():
                            client_disconnected = True
                        else:
                            persister.schedule_cancel_poll()
                    if client_disconnected:
                        # Stop consuming the provider stream now: every further
                        # chunk is generated (and billed upstream) for nobody.
                        # The post-loop code estimates usage for what was
                        # received so the partial turn is still settled.
                        await attempt.close()
                        break
                    delta = ProviderAttempt.delta_text(chunk)
                    if delta:
                        # The model's own words (placeholders and all) are what it is billed for and shown again.
                        attempt.record_text(delta)
                        if guardrail_restorer is not None:
                            delta = guardrail_restorer.feed(delta)
                    if guardrail_restorer is not None and _finish_reason(chunk):
                        # Anything held back goes with the last words, before a client reads the finish.
                        delta = (delta or "") + guardrail_restorer.flush()
                    loose_words = ""
                    if guardrail_restorer is not None and (delta or ProviderAttempt.delta_text(chunk)):
                        _set_delta_text(chunk, delta)
                        if delta and ProviderAttempt.delta_text(chunk) != delta:
                            # A finish chunk with no place for words: they go just before it.
                            loose_words = delta
                    if delta:
                        collected_content += delta
                    # Tool calls are output the provider bills like words, so they count too.
                    generated_len = len(collected_content) + attempt.tool_call_chars
                    if budget_hold_usd is not None and generated_len - budget_checked_at_len >= BUDGET_RECHECK_CHARS:
                        budget_checked_at_len = generated_len
                        budget_hold_usd = await _hold_covering(collected_content, budget_hold_usd)
                        if budget_hold_usd is None:
                            # The budget left cannot bear the reply so far.
                            budget_exceeded = True
                            client_disconnected = True
                            await attempt.close()
                            yield _sse_error_frame(BUDGET_EXCEEDED_MESSAGE)
                            break
                    if not client_disconnected and agent_turn is None:
                        if web_tools is not None and _web_tool_chunk(chunk):
                            # The model's own call of a web tool is the server's to run: only its words go on.
                            if delta:
                                sent_chunks += 1
                                yield _sse_delta_chunk(delta)
                        else:
                            if loose_words:
                                sent_chunks += 1
                                yield _sse_delta_chunk(loose_words)
                            sent_chunks += 1
                            yield f"data: {_serialize_stream_chunk(chunk)}\n\n".encode()
                    # Persist after yield and without awaiting DB: token printing
                    # must not wait on commit. A partial flush after Stop would
                    # re-mark the message as streaming, so skip once cancelled.
                    if delta and persister and agent_turn is None and not client_disconnected:
                        persister.schedule_content(collected_content)

                attempt.finish()
                if guardrail_restorer is not None:
                    tail = guardrail_restorer.flush()
                    if tail:
                        collected_content += tail
                        if not client_disconnected and agent_turn is None:
                            sent_chunks += 1
                            yield _sse_delta_chunk(tail)
                            if persister:
                                persister.schedule_content(collected_content)
                iteration_content = attempt.content
                # Tool calls count only when tools were offered: asked without them (the web tools' last round), a
                # model that calls one anyway is not run again, so the rounds always end.
                offered_tools = bool(completion_kwargs.get("tools"))
                round_calls = (
                    attempt.tool_calls(fallback_prefix=f"call_r{web_tools.rounds + 1}")
                    if web_tools is not None and offered_tools
                    else []
                )
                # A reply of tool calls alone (the browser extension's agent) has no
                # words and is not empty.
                empty_completion = not iteration_content.strip() and not (attempt.has_tool_calls and offered_tools)
                attempt_error = "Upstream model returned an empty completion." if empty_completion else None
                # Stopped before a word came (while the model thought, kept alive): cancelled, not the model's failure.
                stopped_first = empty_completion and client_disconnected
                _absorb(
                    attempt,
                    status="cancelled" if stopped_first else "failed" if empty_completion else "succeeded",
                    error_message="Request cancelled" if stopped_first else attempt_error,
                    completion=attempt.billable_text,
                    track_model=not stopped_first,
                )
                active_event = usage_events[-1]
                attempt = None

                if client_disconnected:
                    break

                if web_tools is not None and round_calls:
                    calls = [ToolCall(id=c["id"], name=c["name"], arguments=c["arguments"]) for c in round_calls]
                    web_tools.rounds += 1
                    # What is searched and read, and the sources, are for the chat: a Gateway client gets the
                    # OpenAI-shaped stream alone.
                    show_web_frames = source == "alpha_router_chat"
                    drafts_before = len(web_tools.mail_drafts)
                    for call in calls:
                        if show_web_frames:
                            yield _sse_alpha_router_frame({"web_activity": web_tools.activity(call)})
                    running = asyncio.ensure_future(
                        asyncio.gather(*(web_tools.run(call) for call in calls), return_exceptions=True)
                    )
                    stopped = False
                    try:
                        while not running.done():
                            await asyncio.wait({running}, timeout=WEB_TOOL_POLL_S)
                            if running.done():
                                break
                            if await _client_stopped():
                                stopped = True
                                break
                            # A search can take a while: the connection is kept alive meanwhile.
                            yield SSE_KEEP_ALIVE
                    finally:
                        if not running.done():
                            running.cancel()
                            with contextlib.suppress(asyncio.CancelledError, Exception):
                                await running
                    if stopped:
                        client_disconnected = True
                        break
                    results = [
                        result
                        if isinstance(result, str)
                        else f"The {call.name} call failed: {failure_message(result)}. Tell the user."
                        for call, result in zip(calls, running.result(), strict=True)
                    ]
                    if web_tools.sources:
                        if persister:
                            persister.set_message_metadata({WEB_SOURCES_META_KEY: list(web_tools.sources)})
                        if show_web_frames:
                            yield _sse_alpha_router_frame({"web_sources": list(web_tools.sources)})
                    if len(web_tools.mail_drafts) > drafts_before:
                        # The drafts the model saved this round: cards the person reviews and sends from.
                        if persister:
                            persister.set_message_metadata({MAIL_DRAFTS_META_KEY: web_tools.mail_drafts})
                        if show_web_frames:
                            yield _sse_alpha_router_frame({"mail_drafts": web_tools.mail_drafts})
                    if web_tools.mail_read and not mail_context_marked:
                        # Email content reached the model: the answer is never learned from, and the chat
                        # loads none of its images (an email could ask for one that carries other mail away).
                        mail_context_marked = True
                        if persister:
                            persister.set_message_metadata({MAIL_CONTEXT_META_KEY: {"read": True}})
                        if show_web_frames:
                            yield _sse_alpha_router_frame({"mail_context": {"read": True}})
                    found_values = web_tools.guardrail_values()
                    if found_values:
                        # Values Guardrails masked in the person's mail are theirs again in the reply.
                        if guardrail_restorer is None:
                            guardrail_restorer = ReplyRestorer(found_values)
                        else:
                            guardrail_restorer.values.update(found_values)
                    if iteration_content.strip():
                        # Words before the calls ("Let me look that up") are kept apart from the answer after them.
                        collected_content += "\n\n"
                        yield _sse_delta_chunk("\n\n")
                    current_messages = current_messages + [
                        {
                            "role": "assistant",
                            "content": iteration_content or None,
                            "tool_calls": [call.as_message_call() for call in calls],
                        },
                        *(
                            {"role": "tool", "tool_call_id": call.id, "content": result}
                            for call, result in zip(calls, results, strict=True)
                        ),
                    ]
                    completion_kwargs["messages"] = current_messages
                    # The next round's prompt, and this round's calls, are priced before it is asked: a turn whose
                    # rounds outgrow the budget left stops here rather than being charged past it.
                    if budget_hold_usd is not None and prompt_count is None:
                        # This round's prompt, counted now when no check counted it while the round streamed.
                        prompt_count = count_prompt_tokens(
                            provider_type=provider_type,
                            model=model,
                            messages=budget_messages,
                            tools=completion_kwargs.get("tools"),
                        )
                    earlier_prompt_tokens += prompt_count or 0
                    prompt_count = None
                    web_calls_text = "\n".join(
                        filter(None, [web_calls_text, *(f"{c.name}({c.arguments})" for c in calls)])
                    )
                    budget_messages = current_messages
                    if budget_hold_usd is not None:
                        budget_hold_usd = await _hold_covering(collected_content, budget_hold_usd)
                        if budget_hold_usd is None:
                            budget_exceeded = True
                            client_disconnected = True
                            yield _sse_error_frame(BUDGET_EXCEEDED_MESSAGE)
                            break
                    if web_tools.last_round:
                        # The rounds are used up: the next answer is asked for with no tools, so it is an answer -
                        # and with the rounds told as words, since a request without tools may not carry tool calls.
                        completion_kwargs.pop("tools", None)
                        completion_kwargs.pop("tool_choice", None)
                        current_messages = flatten_tool_rounds(current_messages)
                        completion_kwargs["messages"] = current_messages
                    continue

                if empty_completion and tools.code_interpreter:
                    await _record_ci_failure(active_event, attempt_error or "Empty Code Interpreter response")
                    if provider == "openrouter" and is_auto_router_model_id(ai_model.external_id):
                        retry_extra_body = await _adaptive_openrouter_extra_body(ai_model)
                        if retry_extra_body:
                            completion_kwargs["extra_body"] = retry_extra_body

                if empty_completion and (not tools.code_interpreter or code_loop.nudge_sent or code_loop.exhausted):
                    success = False
                    error_code = "empty_completion"
                    error_message = (
                        "The upstream model returned no usable content. Retry the request or select a different model."
                    )
                    yield _sse_error_frame(error_message)
                    break

                if not tools.code_interpreter or code_loop.exhausted:
                    break

                code = extract_last_python_block(iteration_content)
                if not code:
                    if code_loop.executed:
                        # Code already ran in this turn, so an answer without a new
                        # block is the normal end of the flow: never nudge again and
                        # never score it as a compatibility failure.
                        break
                    if code_loop.nudge_sent:
                        await _record_ci_failure(
                            active_event,
                            "The model did not emit a runnable Python block after an explicit nudge.",
                            reason_code_override="no_python_block",
                        )
                        break
                    code_loop.nudge_sent = True
                    current_messages = apply_prompt_cache_breakpoints(
                        current_messages
                        + [
                            {"role": "assistant", "content": iteration_content},
                            {"role": "user", "content": code_interpreter_nudge_message(workspace_files)},
                        ]
                    )
                    completion_kwargs["messages"] = current_messages
                    continue

                # Sandbox runs can take tens of seconds, so Stop must be honored
                # both before starting and while waiting for the result.
                if await _client_stopped():
                    break
                try:
                    exec_result = await run_sandbox_until_stopped(
                        code, workspace_files, sandbox_runner=run_python_sandbox, client_stopped=_client_stopped
                    )
                except ValueError as exc:
                    exec_result = SandboxExecutionResult(output=f"Code interpreter error: {exc}", exit_code=1)
                if exec_result is None or await _client_stopped():
                    break
                if isinstance(exec_result, str):
                    exec_result = SandboxExecutionResult(output=exec_result, exit_code=0)

                if exec_result.exit_code == 0:
                    code_loop.executed = True
                    # Resolving the routed model can take a second upstream, so it
                    # is never allowed to delay the user's stream.
                    _spawn_compatibility_task(
                        _log_compatibility_task_errors(
                            _record_code_interpreter_success(
                                ai_model=ai_model,
                                provider=provider,
                                base_url=base_url,
                                api_key=api_key,
                                event=active_event,
                                observed_model_ids=set(code_loop.observed_compatibility_models),
                            )
                        )
                    )

                can_persist_artifacts = bool(
                    source == "alpha_router_chat"
                    and body.get("persist_chat")
                    and user_id
                    and body.get("chat_session_id")
                )

                async def _persist_artifacts(artifacts: Sequence[Any]) -> Sequence[Any]:
                    return await _persist_code_interpreter_artifacts(
                        tuple(artifacts),
                        user_id=int(user_id),
                        username=username,
                        chat_session_id=str(body["chat_session_id"]),
                        model_id=model,
                        source_prompt=_extract_prompt_text(messages),
                    )

                step = await describe_code_step(
                    exec_result,
                    loop=code_loop,
                    can_persist_artifacts=can_persist_artifacts,
                    persist_artifacts=_persist_artifacts,
                    artifact_links_markdown=_artifact_links_markdown,
                )
                collected_content += step.formatted
                await _persist_content(collected_content)
                if not client_disconnected:
                    yield _sse_delta_chunk(step.formatted)

                current_messages = apply_prompt_cache_breakpoints(
                    current_messages
                    + [
                        {"role": "assistant", "content": iteration_content},
                        {"role": "user", "content": step.feedback},
                    ]
                )
                completion_kwargs["messages"] = current_messages
                code_loop.iterations += 1

            _compute_cost()
            if budget_exceeded:
                # Not a provider failure and not a user cancellation: the turn
                # was stopped by us, and the log should say which.
                success = False
                error_code = "budget_exceeded"
                error_message = BUDGET_EXCEEDED_MESSAGE
            if agent_turn is not None and not client_disconnected and success:
                await _review_agent_output()
                yield _sse_delta_chunk(collected_content)
        except GeneratorExit:
            # The ASGI server closed the generator (client gone). Nothing may be
            # yielded from here on; the finally block below still settles.
            was_cancelled = True
            client_disconnected = True
            success = False
            error_code = "client_disconnected"
            error_message = "Request cancelled"
            _absorb_cut_short(error_message)
            raise
        except asyncio.CancelledError as exc:
            was_cancelled = True
            success = False
            error_code = "cancelled"
            error_message = "Request cancelled"
            _absorb_cut_short(str(exc) or error_message)
            raise
        except Exception as exc:  # noqa: BLE001 -- provider failures become an SSE error frame; settlement still runs
            failed_event = None
            if attempt is not None:
                _absorb(attempt, status="failed", error_message=failure_message(exc), completion="")
                failed_event = usage_events[-1]
                attempt = None
                if tools.code_interpreter:
                    await _record_ci_failure(failed_event, failure_message(exc))
            # With function tools, only while nothing reached the client yet: then the whole reply - its
            # tool calls with its words - goes out as one frame. Without it, a stream the provider refused
            # (no endpoint for tools or images, a context too long) says only that the request failed.
            tools_turn = bool(completion_kwargs.get("tools")) and web_tools is None
            # A turn with web tools is asked again whole only while nothing reached the client: the answer asked
            # again would replace words already shown (and an earlier round's words with them).
            whole_reply_only = tools_turn or web_tools is not None
            if _should_retry_non_stream(provider, exc) and (not whole_reply_only or sent_chunks == 0):
                retry = NonStreamRetry(
                    ai_model=ai_model,
                    provider_type=provider_type,
                    model=model,
                    # Asked again whole, a turn with web tools answers from what it has: the calls are not run again.
                    completion_kwargs=(
                        _without_web_tools(completion_kwargs) if web_tools is not None else completion_kwargs
                    ),
                    completion_fn=acompletion,
                )
                retry_stopped = False
                try:
                    if tools_turn:
                        # Asked again whole, the model thinks as long again, with no chunk on the way: the
                        # connection is kept alive meanwhile, and a Stop calls the retry off.
                        waiting = asyncio.ensure_future(retry.run())
                        waiting.add_done_callback(lambda task: task.cancelled() or task.exception())
                        try:
                            async for _ in keep_alive_until(waiting):
                                if await _client_stopped():
                                    retry_stopped = True
                                    break
                                yield SSE_KEEP_ALIVE
                        finally:
                            if not waiting.done():
                                waiting.cancel()
                        if not retry_stopped:
                            await waiting
                    else:
                        await retry.run()
                except GeneratorExit:
                    # The client went while the model was asked again: this handler is not the try's own GeneratorExit
                    # one, so it books the stop itself - or the turn would settle as a success.
                    _book_retry_cut_short(retry)
                    was_cancelled = True
                    client_disconnected = True
                    success = False
                    error_code = "client_disconnected"
                    error_message = "Request cancelled"
                    raise
                except asyncio.CancelledError:
                    _book_retry_cut_short(retry)
                    was_cancelled = True
                    success = False
                    error_code = "cancelled"
                    error_message = "Request cancelled"
                    raise
                except Exception as retry_exc:  # noqa: BLE001 -- error text is surfaced to the caller
                    usage_events.append(
                        retry.usage_event(
                            attempt_index=len(usage_events), status="failed", error_message=failure_message(retry_exc)
                        )
                    )
                    success = False
                    retry_failure = describe_failure(retry_exc)
                    error_code, http_status = retry_failure.code, retry_failure.http_status
                    error_message = _format_provider_error(retry_exc, provider)[:500]
                    yield _sse_error_frame(error_message)
                else:
                    if retry_stopped:
                        # The client went while the model was asked again: nothing is sent, and it is booked as such.
                        client_disconnected = True
                        usage_events.append(
                            retry.usage_event(
                                attempt_index=len(usage_events), status="cancelled", error_message="Request cancelled"
                            )
                        )
                    elif tools_turn and not retry.content.strip() and not retry.tool_calls():
                        # Asked again whole, the model said and did nothing: the step failed, as an empty stream does.
                        usage_events.append(
                            retry.usage_event(
                                attempt_index=len(usage_events),
                                status="failed",
                                error_message="Upstream model returned an empty completion.",
                            )
                        )
                        success = False
                        error_code = "empty_completion"
                        error_message = "The upstream model returned no usable content. Retry the request or select a different model."
                        yield _sse_error_frame(error_message)
                    else:
                        stream_end_at = time.perf_counter()
                        collected_content = (
                            restore_text(retry.content, guardrail_restorer.values)
                            if guardrail_restorer is not None
                            else retry.content
                        )
                        usage_events.append(retry.usage_event(attempt_index=len(usage_events), status="succeeded"))
                        prompt_tokens += retry.prompt_tokens
                        completion_tokens += retry.completion_tokens
                        cached_tokens += retry.cached_tokens
                        if tools_turn and agent_turn is None:
                            yield _sse_message_frame(collected_content, retry.tool_calls())
                        elif retry.content and agent_turn is None:
                            yield _sse_delta_chunk(collected_content)
                            await _persist_content(collected_content)
                        _compute_cost()
                        if agent_turn is not None:
                            await _review_agent_output()
                            yield _sse_delta_chunk(collected_content)
            else:
                success = False
                failure = describe_failure(exc)
                error_code, http_status = failure.code, failure.http_status
                error_message = _format_provider_error(exc, provider)[:500]
                yield _sse_error_frame(error_message)
        finally:
            # Starlette cancels a streaming response through an anyio cancel
            # scope when the client disconnects. anyio delivers that
            # cancellation at *every* subsequent await until the scope exits, so
            # without a shield the first await below re-raises CancelledError and
            # settlement (release hold, RequestLog, persister.finalize, agent
            # finalization) is skipped: the hold leaks until TTL and consumed
            # tokens are never charged. asyncio.shield() alone protects the inner
            # coroutine but not this frame, so shield the whole finalizer.
            with anyio.CancelScope(shield=True):
                if live_chunks is not None:
                    # A client that went while the model thought leaves the wait for its chunk: called off here.
                    with contextlib.suppress(Exception):
                        await live_chunks.aclose()
                elapsed_ms = (
                    (stream_end_at if stream_end_at is not None else time.perf_counter()) - generation_start
                ) * 1000
                response_metadata = await settle_turn(
                    TurnIdentity(
                        request=request,
                        body=body,
                        user_id=user_id,
                        username=username,
                        model=model,
                        prompt_lang=prompt_lang,
                        source=source,
                        alpha_router_api_key_id=alpha_router_api_key_id,
                        user_api_key_id=user_api_key_id,
                        client_app=client_app,
                        project_id_for_billing=project_id_for_billing,
                        stream_reservation_id=stream_reservation_id,
                        agent_turn=agent_turn,
                        injected_memory_ids=injected_memory_ids,
                        project_memory_project_id=project_memory_project_id,
                        injected_project_memory_ids=injected_project_memory_ids,
                        context_fit=ctx.context_fit,
                        recalled_chats=ctx.recalled_chats,
                        memory_context=_with_tool_calls(ctx.memory_context, web_tools),
                    ),
                    TurnOutcome(
                        success=success,
                        error_message=error_message,
                        was_cancelled=was_cancelled,
                        client_disconnected=client_disconnected,
                        prompt_tokens=prompt_tokens,
                        completion_tokens=completion_tokens,
                        cached_tokens=cached_tokens,
                        total_cost=total_cost,
                        usage_events=usage_events,
                        elapsed_ms=elapsed_ms,
                        agent_review=agent_review,
                        agent_output_displayed=agent_output_displayed,
                        error_code=error_code,
                        http_status=http_status,
                    ),
                    db=db,
                    persister=persister,
                    capacity_permit=capacity_permit,
                    capacity_heartbeat_task=capacity_heartbeat_task,
                )
            # Yields must stay outside the shielded scope and never run once the
            # consumer is gone: yielding from a cancelled/closed generator would
            # swallow the cancellation or raise "generator ignored GeneratorExit".
            if response_metadata and not was_cancelled and not client_disconnected:
                meta_payload = json.dumps(
                    {"alpha_router": response_metadata},
                    separators=(",", ":"),
                )
                yield f"data: {meta_payload}\n\n".encode()
            if not was_cancelled and not client_disconnected:
                yield b"data: [DONE]\n\n"


#: How often a running web tool call checks for Stop, and keeps the connection alive.
WEB_TOOL_POLL_S = 2.0


def _with_tool_calls(memory_context: dict | None, web_tools: WebToolLoop | None) -> dict | None:
    """The turn's request-log context with the mail calls it made (tools and arguments, never a body)."""
    calls = web_tools.tool_log() if web_tools is not None else []
    if not calls:
        return memory_context
    return {**(memory_context or {}), "mail_tools": calls}


def _without_web_tools(completion_kwargs: dict[str, Any]) -> dict[str, Any]:
    """A turn's request asked again whole without its web tools: the rounds so far told as words."""
    kwargs = {k: v for k, v in completion_kwargs.items() if k not in ("tools", "tool_choice")}
    if isinstance(kwargs.get("messages"), list):
        kwargs["messages"] = flatten_tool_rounds(kwargs["messages"])
    return kwargs


def _finish_reason(chunk: Any) -> str | None:
    try:
        return getattr(chunk.choices[0], "finish_reason", None) if chunk.choices else None
    except (AttributeError, IndexError, TypeError):
        return None


def _set_delta_text(chunk: Any, text: str) -> None:
    """Put ``text`` in place of a chunk's words (a masked value given back), whatever the chunk's shape."""
    with contextlib.suppress(AttributeError, IndexError, TypeError):
        chunk.choices[0].delta.content = text


def _web_tool_chunk(chunk: Any) -> bool:
    """A chunk of the model's call of a web tool, or the end of one: the server's, never the client's."""
    try:
        choice = chunk.choices[0] if chunk.choices else None
    except (AttributeError, IndexError, TypeError):
        return False
    if choice is None:
        return False
    delta = getattr(choice, "delta", None)
    return bool(getattr(delta, "tool_calls", None)) or getattr(choice, "finish_reason", None) == "tool_calls"


def _sse_alpha_router_frame(payload: dict[str, Any]) -> bytes:
    """An OpenAI-shaped chunk with no choices, carrying what the chat shows beside the answer."""
    return f"data: {json.dumps({'choices': [], 'alpha_router': payload}, ensure_ascii=False)}\n\n".encode()


async def _end_request_transaction(db: AsyncSession) -> None:
    """Commit (or roll back) whatever the request session has open so its
    connection goes back to the pool while we await the provider."""
    try:
        if db.in_transaction():
            await db.commit()
    except Exception:
        logger.warning("Could not commit request session before provider call; rolling back", exc_info=True)
        try:
            await db.rollback()
        except Exception:
            logger.debug("rollback after failed pre-provider commit failed", exc_info=True)


def _finish_cut_short(attempt: ProviderAttempt) -> str:
    """Finish an attempt the client cut short and return what it generated, to bill.

    The provider reports usage in the last chunk of a stream, which an attempt
    cut short has usually not received. ``finish`` then estimates the tokens
    from what did arrive, as it does for a stream that ends without usage.
    Booked without it, the attempt had no usage and was priced at nothing:
    stopping a reply just before its last chunk made the reply free, and so did
    stopping one of the browser agent's steps, whose tool calls are all it
    generates.

    Synchronous, because it runs in ``stream_chat``'s cancellation handlers. If
    the estimate fails, the attempt is booked without one, as before, rather
    than losing the settlement to the error.
    """
    try:
        attempt.finish()
        return attempt.billable_text
    except Exception:
        logger.exception("Could not estimate the usage of a reply cut short; booking it without an estimate")
        return ""


async def _guard_embedding_input(
    db: AsyncSession,
    body: dict,
    *,
    ai_model: AIModel | None,
    user_id: int | None,
    alpha_router_api_key_id: int | None,
    source: str | None,
) -> None:
    """Guardrails on the texts to embed (the Gateway channel): masked in place, or refused (422)."""
    from app.services.guardrail_turn import guard_texts

    if ai_model is None:
        return
    value = body.get("input")
    single = isinstance(value, str)
    items = [value] if single else list(value) if isinstance(value, list) else []
    texts = [item if isinstance(item, str) else "" for item in items]
    if not any(texts):
        return  # token arrays: no text to read
    guarded = await guard_texts(
        db,
        texts,
        channel="gateway",
        ai_model=ai_model,
        user_id=user_id,
        alpha_router_api_key_id=alpha_router_api_key_id,
        source=source,
    )
    guarded.raise_if_refused()
    if guarded.values:
        masked = [new if isinstance(old, str) else old for old, new in zip(items, guarded.texts, strict=True)]
        body["input"] = masked[0] if single else masked


def _embedding_input_text(input_value) -> str:
    if isinstance(input_value, str):
        return input_value
    if isinstance(input_value, list):
        return "\n".join(str(x) for x in input_value if x is not None)
    return ""


def _embedding_cost_usd(ai_model: AIModel, prompt_tokens: int) -> float:
    if prompt_tokens <= 0:
        return 0.0
    in_rate = _usable_cost_per_1k(ai_model.input_cost_per_1k)
    if in_rate is None:
        return 0.0
    return _sanitize_cost_usd((prompt_tokens / 1000) * in_rate)


async def create_embedding(
    db: AsyncSession,
    body: dict,
    *,
    user_id: int | None,
    username: str,
    source: str,
    skip_budget: bool,
    alpha_router_api_key_id: int | None,
    user_api_key_id: int | None,
    client_app: str | None,
    source_ip: str | None,
) -> dict:
    """OpenAI-compatible embeddings proxy for gateway clients."""
    start = time.perf_counter()
    if not body.get("model"):
        raise HTTPException(status_code=400, detail="model is required")
    if body.get("input") is None:
        raise HTTPException(status_code=400, detail="input is required")

    resolved = await preflight_stream_chat(
        db,
        body,
        user_id=user_id,
        skip_budget=skip_budget,
        alpha_router_api_key_id=alpha_router_api_key_id,
        operation="embedding",
        source=source,
    )
    await _guard_embedding_input(
        db,
        body,
        ai_model=resolved.ai_model,
        user_id=user_id,
        alpha_router_api_key_id=alpha_router_api_key_id,
        source=source,
    )
    await db.commit()
    ai_model = resolved.ai_model
    model = resolved.model_id
    provider = (resolved.provider_type or ai_model.provider_type or "").lower()
    prompt_lang = detect_prompt_language(_embedding_input_text(body.get("input")))
    prompt_tokens = 0
    cached_tokens = 0
    total_cost = 0.0
    success = True
    error_message = None
    usage_events: list[PendingUsageEvent] = []
    attempt_started_at = datetime.datetime.utcnow()
    response = None

    embed_kwargs: dict = {
        "input": body.get("input"),
        "api_key": resolved.api_key,
        # LiteLLM's embedding call reads the address from api_base only (base_url is ignored there).
        "api_base": resolved.base_url,
        "caching": True,
    }
    if body.get("dimensions") is not None:
        embed_kwargs["dimensions"] = body["dimensions"]
    if body.get("encoding_format"):
        embed_kwargs["encoding_format"] = body["encoding_format"]
    model = _apply_litellm_provider_kwargs(embed_kwargs, provider, resolved.model_id)

    try:
        response = await aembedding(**embed_kwargs)
        pt, _, cache = _usage_from_response(response)
        prompt_tokens = pt
        if prompt_tokens == 0 and getattr(response, "usage", None):
            prompt_tokens = int(getattr(response.usage, "total_tokens", 0) or 0)
        if prompt_tokens == 0:
            # token_counter takes the model alone; a custom_llm_provider argument made it raise.
            try:
                prompt_tokens = int(
                    litellm.token_counter(model=model, text=_embedding_input_text(body.get("input"))) or 0
                )
            except Exception:  # noqa: BLE001 -- a best-effort estimate; the usage event is recorded either way
                logger.debug("embedding token count failed for %s", model, exc_info=True)
        cached_tokens = cache
        usage_events.append(
            capture_usage_event(
                response,
                ai_model=ai_model,
                provider_type=provider,
                service_type="embedding",
                operation_name="embedding",
                model_id=model,
                status="succeeded",
                started_at=attempt_started_at,
                completed_at=datetime.datetime.utcnow(),
                prompt_tokens=prompt_tokens,
                completion_tokens=0,
                cached_tokens=cached_tokens,
                prompt=body.get("input"),
            )
        )
        total_cost = sum(
            float(event.quote.final_cost_usd) for event in usage_events if event.quote.final_cost_usd is not None
        )
        payload = response.model_dump() if hasattr(response, "model_dump") else dict(response)
    except Exception as exc:
        success = False
        error_message = _format_provider_error(exc, provider)[:500]
        usage_events.append(
            capture_usage_event(
                response,
                ai_model=ai_model,
                provider_type=provider,
                service_type="embedding",
                operation_name="embedding",
                model_id=model,
                status="failed",
                started_at=attempt_started_at,
                completed_at=datetime.datetime.utcnow(),
                prompt_tokens=prompt_tokens,
                completion_tokens=0,
                cached_tokens=cached_tokens,
                prompt=body.get("input"),
                error_message=failure_message(exc),
            )
        )
        raise HTTPException(status_code=502, detail=error_message) from exc
    finally:
        elapsed_ms = (time.perf_counter() - start) * 1000
        try:
            async with AsyncSessionLocal() as log_db:
                await log_usage(
                    log_db,
                    user_id=user_id,
                    username=username,
                    model_id=model,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=0,
                    cached_tokens=cached_tokens,
                    total_cost_usd=total_cost,
                    response_time_ms=elapsed_ms,
                    prompt_language=prompt_lang,
                    source_ip=source_ip,
                    source=source,
                    success=success,
                    error_message=error_message,
                    alpha_router_api_key_id=alpha_router_api_key_id,
                    user_api_key_id=user_api_key_id,
                    client_app=client_app,
                    budget_reservation_id=getattr(
                        resolved,
                        "budget_reservation_id",
                        None,
                    ),
                    usage_events=usage_events,
                    operation_type="embedding",
                )
                await log_db.commit()
        except Exception:
            import logging

            logging.getLogger("app.services.proxy_service").exception(
                "Embedding usage settlement failed; reservation will expire safely"
            )

    return payload
