"""Authentication: local, LDAP, SAML 2.0 SP, generic OIDC."""

import asyncio
import logging

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from fastapi.responses import Response as RawResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.config import get_settings
from app.core.security import create_access_token, session_id_from_request, verify_password
from app.database import get_db
from app.models.user import User
from app.services.auth_config import get_provider_config
from app.services.auth_events_service import method_for, record_auth_event
from app.services.auth_exchange import consume_code, generate_code, store_token
from app.services.auth_urls import validate_frontend_url
from app.services.ldap_auth import (
    LDAP_UNAVAILABLE_MESSAGE,
    LdapUnavailableError,
    authenticate_ldap_sync,
    map_ldap_profile,
)
from app.services.oidc_client import (
    STATE_COOKIE_NAME,
    build_authorize_url,
    build_profile_from_claims,
    clear_state_cookie_params,
    end_session_url,
    exchange_code_for_tokens,
    fetch_userinfo,
    generate_flow_params,
    sign_state_cookie,
    state_cookie_params,
    validate_id_token,
    validate_issuer_url,
    verify_state_cookie,
)
from app.services.feature_access_service import decide_all
from app.services.rbac import primary_role_slug, session_payload_for_slugs
from app.services.saml_sp import (
    login_redirect_url,
    logout_redirect_url,
    peek_in_response_to,
    process_acs,
    sp_metadata_xml,
)
from app.services.saml_state import (
    SamlStateUnavailable,
    register_assertion,
    remember_authn_request,
    take_authn_request,
)
from app.services.sso_binding import PAYLOAD_KEY as SSO_BROWSER_KEY
from app.services.sso_binding import bind_browser, browser_digest, forget_browser, same_browser
from app.services.session_cookie import clear_session_cookies, new_csrf_token, set_session_cookies
from app.services.exchange_mail import session_features as mail_session_features
from app.services.support_tickets import load_settings as load_ticket_settings
from app.services.user_chat_storage_service import ensure_user_chat_store
from app.services.user_lifecycle_service import record_user_login
from app.services.user_role_service import get_user_role_slugs
from app.services.username_norm import find_user_by_username_ci, normalize_username

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()
logger = logging.getLogger(__name__)


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str = ""
    token_type: str = "bearer"
    role: str = ""
    is_active: bool = True
    requires_2fa: bool = False
    pending_token: str | None = None


class ExchangeRequest(BaseModel):
    code: str


class TwoFaLoginRequest(BaseModel):
    pending_token: str
    code: str


@router.get("/session")
async def auth_session(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    slugs = await get_user_role_slugs(db, user.id)
    sections = await decide_all(db, user)
    return {
        "username": user.username,
        "display_name": user.display_name,
        "role": primary_role_slug(slugs),
        "is_active": bool(user.is_active),
        "auth_provider": user.auth_provider or "local",
        **session_payload_for_slugs(slugs),
        # Feature switches the UI needs to hide a section a deployment left out.
        "features": {
            "agents_platform": bool(settings.agents_platform_enabled),
            "pwa_service_worker": bool(settings.pwa_service_worker_enabled),
            "pwa_install_prompt": bool(settings.pwa_install_prompt_enabled),
            # Feature Access: whether this account may open the web Chat and Projects, create a project,
            # use personal API keys and use the browser extension.
            "chat": sections["chat"].allowed,
            "projects": sections["projects"].allowed,
            "project_create": sections["project_create"].allowed,
            "api_keys": sections["api_keys"].allowed,
            "extension": sections["extension"].allowed,
            # Tickets: whether the user panel offers Support (the administrator's on/off switch).
            "support": (await load_ticket_settings(db)).enabled,
            # Exchange EWS: "connections" offers Connections in the profile menu; "exchange_mail" shows the
            # mailbox sign by the chat box (connected and working).
            **(await mail_session_features(db, user)),
        },
    }


@router.post("/logout")
async def logout_local(
    request: Request,
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke all previously-issued JWTs for this user."""
    from app.services.presence_service import clear_presence

    # Read before the cookie is cleared: this is the session the person
    # signed out from. token_version ends every other one too, and the row
    # says so (scope=all_sessions) rather than pretending otherwise.
    session_id = session_id_from_request(request)
    user.token_version = int(user.token_version or 0) + 1
    await db.commit()
    await record_auth_event(
        event_type="logout",
        user=user,
        auth_method=method_for(user),
        session_id=session_id,
        request=request,
    )
    await clear_presence(user.id)
    clear_session_cookies(response, request=request)
    return {"ok": True}


@router.get("/password-policy")
async def password_policy() -> dict:
    """The rules a new password must meet, for the forms that set one (the server checks them again)."""
    from app.services.password_policy import common_passwords, min_length, password_rules

    return {
        "min_length": min_length(),
        "rules": [{"key": rule.key, "label": rule.label} for rule in password_rules()],
        "common": common_passwords(),
    }


@router.get("/methods")
async def auth_methods(db: AsyncSession = Depends(get_db)):
    ldap_cfg = await get_provider_config(db, "ldap")
    saml_cfg = await get_provider_config(db, "saml")
    oidc_cfg = await get_provider_config(db, "oidc")
    from app.services.email_signup_service import methods_available

    return {
        "ldap": bool(ldap_cfg.get("enabled")),
        "saml": bool(saml_cfg.get("enabled")),
        "oidc": bool(oidc_cfg.get("enabled")),
        # Self sign-up and password reset by an emailed code (each needs its switch and SMTP).
        **(await methods_available(db)),
    }


def _jti(token: str) -> str | None:
    from app.core.security import decode_access_token

    payload = decode_access_token(token)
    return str(payload["jti"]) if payload and payload.get("jti") else None


async def _token_response(
    db: AsyncSession,
    user: User,
    response: Response,
    request: Request,
) -> TokenResponse:
    if user.deleted_at is not None:
        raise HTTPException(status_code=401, detail="Account removed")
    await record_user_login(db, user)
    await db.commit()
    slugs = await get_user_role_slugs(db, user.id)
    primary = primary_role_slug(slugs)
    token = create_access_token(user.username, primary, token_version=user.token_version)
    set_session_cookies(response, access_token=token, request=request)
    await record_auth_event(
        event_type="login_success",
        user=user,
        auth_method=method_for(user),
        session_id=_jti(token),
        request=request,
    )
    settings = get_settings()
    body_token = token if settings.allow_legacy_bearer_auth else ""
    return TokenResponse(
        access_token=body_token,
        role=primary,
        is_active=bool(user.is_active),
    )


@router.post("/login", response_model=TokenResponse)
async def login_local(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    username = body.username.strip()
    from app.services.client_ip import resolve_client_ip
    from app.services.rate_limit import check_login_rate_limit

    source_ip = resolve_client_ip(request)
    try:
        await check_login_rate_limit(normalize_username(username) or username, source_ip)
    except HTTPException as exc:
        # The limiter raised before anything was looked up, so nothing else on
        # this path will write a row. This is the attempt brute-force detection
        # most needs to see, and it was the one that went unrecorded.
        await record_auth_event(
            event_type="login_rate_limited",
            user=None,
            username=username,
            reason_code="rate_limited",
            reason_detail=str(exc.detail)[:200] if exc.detail else None,
            auth_method="local",
            request=request,
        )
        raise
    user = await find_user_by_username_ci(db, username)
    if user and user.deleted_at is not None:
        await record_auth_event(
            event_type="login_failed",
            user=user,
            username=username,
            reason_code="account_deleted",
            auth_method=method_for(user),
            request=request,
        )
        raise HTTPException(status_code=401, detail="Account removed")
    if user and user.hashed_password:
        if verify_password(body.password, user.hashed_password):
            await ensure_user_chat_store(db, user.id)
            # TOTP is a property of the account, not of the credential that
            # authenticated it: an LDAP-linked row with 2FA enrolled must still
            # be challenged (a directory re-link used to switch 2FA off here).
            if bool(user.totp_enabled):
                return await _two_factor_challenge(user)
            return await _token_response(db, user, response, request)
        if (user.auth_provider or "local") == "local":
            await record_auth_event(
                event_type="login_failed",
                user=user,
                username=username,
                reason_code="bad_password",
                auth_method="local",
                request=request,
            )
            raise HTTPException(status_code=401, detail="Invalid username or password")

    ldap_cfg = await get_provider_config(db, "ldap")
    if ldap_cfg.get("enabled"):
        timeout = max(3, int(settings.ldap_login_timeout_seconds))
        try:
            profile = await asyncio.wait_for(
                asyncio.to_thread(authenticate_ldap_sync, username, body.password, ldap_cfg),
                timeout=timeout,
            )
        except (TimeoutError, LdapUnavailableError) as exc:
            # Not the person's fault, still a sign-in that did not happen. An
            # operator looking at a run of these sees an outage, not an attack.
            await record_auth_event(
                event_type="login_failed",
                user=user,
                username=username,
                reason_code="ldap_unavailable",
                reason_detail=str(exc) or None,
                auth_method="ldap",
                request=request,
            )
            detail = (
                LDAP_UNAVAILABLE_MESSAGE if isinstance(exc, TimeoutError) else (str(exc) or LDAP_UNAVAILABLE_MESSAGE)
            )
            raise HTTPException(status_code=503, detail=detail) from exc
        if profile:
            user = await _upsert_directory_user(db, profile, "ldap")
            if bool(user.totp_enabled):
                return await _two_factor_challenge(user)
            return await _token_response(db, user, response, request)
        # The directory was asked and said no.
        await record_auth_event(
            event_type="login_failed",
            user=user,
            username=username,
            reason_code="ldap_rejected",
            auth_method="ldap",
            request=request,
        )
        raise HTTPException(status_code=401, detail="Invalid username or password")

    # No local password matched and no directory to ask. The administrator
    # sees which it was; the person sees the same message either way.
    await record_auth_event(
        event_type="login_failed",
        user=user,
        username=username,
        reason_code="no_such_user" if user is None else "unknown",
        auth_method=method_for(user) if user is not None else "local",
        request=request,
    )
    raise HTTPException(status_code=401, detail="Invalid username or password")


async def _two_factor_challenge(user: User) -> TokenResponse:
    """Issue the short-lived pending token that /login/2fa exchanges for a session."""
    from app.services.twofa_pending import generate_pending_token, store_pending

    pending = generate_pending_token()
    await store_pending(
        pending,
        {"user_id": user.id, "username": user.username, "purpose": "login_2fa"},
    )
    return TokenResponse(
        access_token="",
        token_type="2fa_pending",
        role="",
        is_active=bool(user.is_active),
        requires_2fa=True,
        pending_token=pending,
    )


@router.post("/login/2fa", response_model=TokenResponse)
async def login_2fa(
    body: TwoFaLoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """Complete local login after password when TOTP is enabled."""
    from app.services.client_ip import resolve_client_ip
    from app.services.rate_limit import check_rate_limit
    from app.services.totp_service import (
        consume_backup_code,
        decrypt_totp_secret,
        verify_totp_code,
    )
    from app.services.twofa_pending import consume_pending

    source_ip = resolve_client_ip(request)
    await check_rate_limit(
        f"login2fa:ip:{source_ip or 'unknown'}",
        limit=30,
        window_seconds=60,
        fail_closed=True,
    )
    pending = await consume_pending(body.pending_token.strip())
    if not pending or pending.get("purpose") != "login_2fa":
        raise HTTPException(status_code=401, detail="Invalid or expired 2FA session")
    user = (await db.execute(select(User).where(User.id == int(pending["user_id"])))).scalars().first()
    if not user or user.deleted_at is not None or not user.totp_enabled:
        raise HTTPException(status_code=401, detail="Invalid or expired 2FA session")
    await check_rate_limit(
        f"login2fa:user:{user.id}",
        limit=15,
        window_seconds=60,
        fail_closed=True,
    )

    secret = decrypt_totp_secret(user.totp_secret_encrypted)
    code = body.code.strip()
    ok = bool(secret and verify_totp_code(secret, code))
    if not ok:
        remaining = consume_backup_code(
            user.totp_backup_codes_hashed if isinstance(user.totp_backup_codes_hashed, list) else None,
            code,
        )
        if remaining is None:
            await record_auth_event(
                event_type="login_failed",
                user=user,
                reason_code="twofa_failed",
                auth_method=method_for(user),
                request=request,
            )
            raise HTTPException(status_code=401, detail="Invalid authentication code")
        user.totp_backup_codes_hashed = remaining
        await db.commit()

    await ensure_user_chat_store(db, user.id)
    return await _token_response(db, user, response, request)


def _request_public_url(request: Request) -> str:
    """Absolute URL for the current request path (for python3-saml)."""
    from app.services.auth_urls import public_api_base

    return f"{public_api_base()}{request.url.path}"


@router.get("/saml/login")
async def saml_login(request: Request, db: AsyncSession = Depends(get_db)):
    cfg = await get_provider_config(db, "saml")
    if not cfg.get("enabled"):
        raise HTTPException(status_code=400, detail="SAML is disabled")
    try:
        url, request_id = await asyncio.to_thread(login_redirect_url, cfg, _request_public_url(request))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"SAML login failed: {exc}") from exc
    redirect = RedirectResponse(url)
    browser = bind_browser(request, redirect)
    try:
        await remember_authn_request(request_id, browser=browser)
    except SamlStateUnavailable as exc:
        raise HTTPException(status_code=503, detail="SAML login is temporarily unavailable") from exc
    return redirect


@router.post("/saml/acs")
async def saml_acs(
    request: Request,
    SAMLResponse: str = Form(...),
    RelayState: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
):
    del RelayState
    cfg = await get_provider_config(db, "saml")
    if not cfg.get("enabled"):
        raise HTTPException(status_code=400, detail="SAML is disabled")
    form = {"SAMLResponse": SAMLResponse}

    # 1. The Response must answer an AuthnRequest this SP issued and not yet
    #    consumed. The id is read untrusted here; python3-saml re-checks it
    #    against the signed assertion inside process_acs.
    in_response_to = peek_in_response_to(SAMLResponse)
    try:
        # What /saml/login recorded with the request: the digest of the browser
        # that started it. The IdP's form POST is cross-site, so the binding
        # cookie is not sent here; it is checked at /sso/exchange instead.
        solicited = await take_authn_request(in_response_to)
    except SamlStateUnavailable as exc:
        raise HTTPException(status_code=503, detail="SAML login is temporarily unavailable") from exc
    if not solicited:
        await _audit_saml_rejection(db, request, "unsolicited_or_replayed_response", in_response_to)
        raise HTTPException(
            status_code=401,
            detail="SAML response does not match an outstanding login request",
        )

    try:
        profile = await asyncio.to_thread(
            process_acs, cfg, _request_public_url(request), form, request_id=in_response_to
        )
    except ValueError as exc:
        await _audit_saml_rejection(db, request, "assertion_invalid", in_response_to)
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        await _audit_saml_rejection(db, request, "assertion_invalid", in_response_to)
        raise HTTPException(status_code=401, detail=f"SAML ACS failed: {exc}") from exc

    # 2. Defense in depth: the same assertion must never log in twice.
    assertion_id = str(profile.pop("assertion_id", "") or "")
    not_on_or_after = profile.pop("assertion_not_on_or_after", None)
    try:
        fresh = await register_assertion(assertion_id, not_on_or_after)
    except SamlStateUnavailable as exc:
        raise HTTPException(status_code=503, detail="SAML login is temporarily unavailable") from exc
    if not fresh:
        await _audit_saml_rejection(db, request, "assertion_replayed", assertion_id)
        raise HTTPException(status_code=401, detail="SAML assertion was already used")

    user = await _upsert_directory_user(db, profile, "saml")
    slugs = await get_user_role_slugs(db, user.id)
    await record_user_login(db, user)
    await db.commit()
    jwt_token = create_access_token(user.username, primary_role_slug(slugs), token_version=user.token_version)
    # Recorded here, at the ACS, and not at /sso/exchange: this is where the
    # assertion became an Alpharouter account, and the exchange that follows
    # is a code swap the browser performs without user involvement.
    await record_auth_event(
        event_type="login_success",
        user=user,
        auth_method="saml",
        session_id=_jti(jwt_token),
        request=request,
    )
    xchg_code = generate_code()
    await store_token(
        xchg_code,
        {
            "token": jwt_token,
            "role": primary_role_slug(slugs),
            "username": user.username,
            "is_active": bool(user.is_active),
            SSO_BROWSER_KEY: solicited if solicited and solicited != "1" else None,
        },
    )
    try:
        frontend_url = validate_frontend_url(settings.frontend_url)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Invalid frontend redirect configuration") from exc
    # 303, not Starlette's default 307: the IdP delivered the assertion as a
    # form POST, and a 307 makes the browser repeat that POST against the
    # login page, which only answers GET (405 Method Not Allowed).
    return RedirectResponse(f"{frontend_url}/login?code={xchg_code}", status_code=303)


async def _audit_saml_rejection(db: AsyncSession, request: Request, reason: str, ref: str | None) -> None:
    """Record a refused SAML Response; never let bookkeeping mask the 401.

    Two rows on purpose. ``saml_response_rejected`` in the security trail is
    the protocol-level fact and predates the sign-in table; the ``login_failed``
    row is what puts the attempt on the same page as every other failed
    sign-in. The identity provider knows who it was; we do not, so ``user``
    is None and ``reason_detail`` carries the protocol reason.
    """
    await record_auth_event(
        event_type="login_failed",
        user=None,
        reason_code="saml_rejected",
        reason_detail=reason,
        auth_method="saml",
        request=request,
    )
    try:
        from app.services.client_ip import resolve_client_ip
        from app.services.security_audit import log_security_event

        await log_security_event(
            db,
            actor=None,
            actor_ip=resolve_client_ip(request),
            action="saml_response_rejected",
            resource_type="saml",
            resource_id=(ref or "")[:64] or None,
            detail={"reason": reason},
        )
        await db.commit()
    except Exception:
        logger.warning("could not record SAML rejection audit event", exc_info=True)


async def _sso_exchange(
    body: ExchangeRequest,
    response: Response,
    request: Request,
) -> TokenResponse:
    """Exchange a one-time SSO code for the Alpharouter session (keeps JWT out of the URL)."""
    payload = await consume_code(body.code)
    if not payload:
        # A code that was already used, or guessed. There is no account to
        # name; the address and the time are the whole story.
        await record_auth_event(
            event_type="login_failed",
            user=None,
            reason_code="sso_code_invalid",
            request=request,
        )
        raise HTTPException(status_code=401, detail="Invalid or expired login code")
    if not same_browser(payload, request):
        # Login CSRF: a code issued to another browser (an attacker's own
        # sign-in, its link sent to someone else). The code is spent either way.
        await record_auth_event(
            event_type="login_failed",
            user=None,
            reason_code="sso_code_other_browser",
            request=request,
        )
        raise HTTPException(status_code=401, detail="Invalid or expired login code")
    set_session_cookies(response, access_token=payload["token"], request=request)
    forget_browser(response)
    settings = get_settings()
    body_token = payload["token"] if settings.allow_legacy_bearer_auth else ""
    return TokenResponse(
        access_token=body_token,
        token_type="bearer",
        role=payload.get("role", "user"),
        is_active=bool(payload.get("is_active", True)),
    )


@router.post("/sso/exchange")
async def sso_exchange(body: ExchangeRequest, response: Response, request: Request):
    return await _sso_exchange(body, response, request)


@router.post("/saml/exchange")
async def saml_exchange(body: ExchangeRequest, response: Response, request: Request):
    """Compatibility alias for shared SSO exchange."""
    return await _sso_exchange(body, response, request)


@router.get("/oidc/login")
async def oidc_login(request: Request, db: AsyncSession = Depends(get_db)):
    cfg = await get_provider_config(db, "oidc")
    if not cfg.get("enabled"):
        raise HTTPException(status_code=400, detail="OIDC is disabled")
    try:
        validate_issuer_url(cfg.get("issuer") or "")
        if not (cfg.get("client_id") or "").strip():
            raise ValueError("OIDC client_id is not configured")
        params = generate_flow_params()
        url = await asyncio.to_thread(build_authorize_url, cfg, params)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="OIDC configuration error") from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail="OIDC login failed") from exc
    resp = RedirectResponse(url)
    resp.set_cookie(value=sign_state_cookie(params), **state_cookie_params())
    bind_browser(request, resp)
    return resp


@router.get("/oidc/callback")
async def oidc_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    cfg = await get_provider_config(db, "oidc")
    if not cfg.get("enabled"):
        raise HTTPException(status_code=400, detail="OIDC is disabled")
    cookie_value = request.cookies.get(STATE_COOKIE_NAME)
    flow = verify_state_cookie(cookie_value, state or "")
    if flow is None or not code:
        await record_auth_event(
            event_type="login_failed",
            user=None,
            reason_code="oidc_rejected",
            reason_detail="state cookie missing, expired or mismatched",
            auth_method="oidc",
            request=request,
        )
        raise HTTPException(status_code=400, detail="Invalid or expired OIDC state")
    try:
        tokens = await asyncio.to_thread(exchange_code_for_tokens, cfg, code=code, code_verifier=flow.code_verifier)
        claims = await asyncio.to_thread(
            validate_id_token,
            tokens["id_token"],
            issuer=cfg["issuer"],
            audience=cfg["client_id"],
            nonce=flow.nonce,
        )
        userinfo: dict = {}
        access = tokens.get("access_token")
        if access:
            userinfo = await asyncio.to_thread(fetch_userinfo, cfg, access) or {}
        profile = build_profile_from_claims(cfg, claims, userinfo)
    except ValueError as exc:
        await record_auth_event(
            event_type="login_failed",
            user=None,
            reason_code="oidc_rejected",
            reason_detail=str(exc),
            auth_method="oidc",
            request=request,
        )
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        # The exception text may name a URL or a token; the row gets the class.
        await record_auth_event(
            event_type="login_failed",
            user=None,
            reason_code="oidc_rejected",
            reason_detail=type(exc).__name__,
            auth_method="oidc",
            request=request,
        )
        raise HTTPException(status_code=401, detail="OIDC authentication failed") from exc

    user = await _upsert_directory_user(db, profile, "oidc")
    slugs = await get_user_role_slugs(db, user.id)
    await record_user_login(db, user)
    await db.commit()
    jwt_token = create_access_token(user.username, primary_role_slug(slugs), token_version=user.token_version)
    await record_auth_event(
        event_type="login_success",
        user=user,
        auth_method="oidc",
        session_id=_jti(jwt_token),
        request=request,
    )
    xchg_code = generate_code()
    await store_token(
        xchg_code,
        {
            "token": jwt_token,
            "role": primary_role_slug(slugs),
            "username": user.username,
            "is_active": bool(user.is_active),
            # The callback is a top-level GET from the IdP, so the Lax binding
            # cookie /oidc/login set is sent here.
            SSO_BROWSER_KEY: browser_digest(request),
        },
    )
    try:
        frontend_url = validate_frontend_url(settings.frontend_url)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Invalid frontend redirect configuration") from exc
    redirect = RedirectResponse(f"{frontend_url}/login?code={xchg_code}")
    redirect.delete_cookie(**clear_state_cookie_params())
    return redirect


def _require_top_level_navigation(request: Request) -> None:
    """Refuse a logout that the user did not navigate to.

    These endpoints are GET because they end in a redirect to the identity
    provider's single-logout URL, which only a top-level navigation can follow -
    so they cannot simply become POST. But they also bump ``token_version``, and
    ``CsrfProtectionMiddleware`` only guards unsafe methods, so
    ``<img src=".../api/auth/oidc/logout">`` on any page terminated every
    session of any logged-in visitor.

    ``Sec-Fetch-Dest`` distinguishes the two: a real navigation says
    ``document``, an image or a background fetch says something else. A browser
    old enough not to send the header is allowed through - there is nothing
    better available for it, and the outcome is a forced logout, not a
    disclosure.
    """

    dest = (request.headers.get("sec-fetch-dest") or "").strip().lower()
    if dest and dest != "document":
        raise HTTPException(status_code=400, detail="Logout must be a top-level navigation")


@router.get("/oidc/logout")
async def oidc_logout(request: Request, db: AsyncSession = Depends(get_db)):
    _require_top_level_navigation(request)
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        from app.core.security import decode_access_token

        payload = decode_access_token(token)
        username = payload.get("sub") if payload else None
        if username:
            user = (await db.execute(select(User).where(User.username == username))).scalars().first()
            if user:
                user.token_version = int(user.token_version or 0) + 1
                await db.commit()
    try:
        frontend_url = validate_frontend_url(settings.frontend_url)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Invalid frontend redirect configuration") from exc
    cfg = await get_provider_config(db, "oidc")
    slo = None
    if cfg.get("enabled"):
        try:
            slo = await asyncio.to_thread(end_session_url, cfg)
        except Exception:  # noqa: BLE001 -- falls back to a safe default value
            slo = None
    response = RedirectResponse(slo or f"{frontend_url}/login")
    clear_session_cookies(response, request=request)
    return response


@router.get("/saml/metadata")
async def saml_metadata(db: AsyncSession = Depends(get_db)):
    """Public SP metadata when SAML is enabled; opaque 404 otherwise.

    SP metadata is intentionally unauthenticated (standard SAML practice) but
    is not advertised while the provider is disabled. Generation does not
    require IdP metadata.
    """
    cfg = await get_provider_config(db, "saml")
    if not cfg.get("enabled"):
        raise HTTPException(status_code=404, detail="Not Found")
    try:
        xml = await asyncio.to_thread(sp_metadata_xml, cfg)
    except Exception:  # noqa: BLE001 -- public endpoint must not leak configuration details
        # Avoid leaking configuration details on a public endpoint.
        raise HTTPException(status_code=404, detail="Not Found") from None
    return RawResponse(content=xml, media_type="application/samlmetadata+xml")


@router.get("/saml/logout")
async def saml_logout(request: Request, db: AsyncSession = Depends(get_db)):
    """Terminate the Alpharouter session and optionally redirect to IdP SLO."""
    _require_top_level_navigation(request)
    token = request.cookies.get(settings.session_cookie_name)
    name_id: str | None = None
    if token:
        from app.core.security import decode_access_token

        payload = decode_access_token(token)
        username = payload.get("sub") if payload else None
        if username:
            user = (await db.execute(select(User).where(User.username == username))).scalars().first()
            if user:
                name_id = user.external_id
                user.token_version = int(user.token_version or 0) + 1
                await db.commit()

    try:
        frontend_url = validate_frontend_url(settings.frontend_url)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Invalid frontend redirect configuration") from exc

    cfg = await get_provider_config(db, "saml")
    slo_url = None
    if cfg.get("enabled"):
        try:
            slo_url = await asyncio.to_thread(logout_redirect_url, cfg, _request_public_url(request), name_id)
        except Exception:  # noqa: BLE001 -- falls back to a safe default value
            slo_url = None

    response = RedirectResponse(slo_url or f"{frontend_url}/login")
    clear_session_cookies(response, request=request)
    return response


@router.get("/csrf")
async def csrf_token(
    response: Response,
    user: User = Depends(get_current_user),
):
    """Refresh the readable double-submit token without exposing the JWT."""
    del user
    csrf = new_csrf_token()
    settings = get_settings()
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf,
        httponly=False,
        secure=settings.environment.lower() == "production",
        samesite="lax",
        path="/",
        max_age=max(300, int(settings.jwt_expire_minutes) * 60),
    )
    return {"csrf_token": csrf}


async def _upsert_directory_user(db: AsyncSession, profile: dict, provider: str) -> User:
    """Upsert a directory (LDAP/SAML/OIDC) user WITHOUT cross-provider takeover.

    * SAML: stable identity is NameID (external_id).
    * OIDC: stable identity is ``sub`` (external_id).
    * LDAP: objectGUID when the directory exposes one, else username.
    Username collision with a different provider is rejected (409).
    Existing usernames are matched case-insensitively and not auto-renamed.
    """
    from app.services.username_norm import find_user_by_username_ci, normalize_username

    raw_username = (profile.get("username") or "").strip()
    username = normalize_username(raw_username)
    if not username:
        raise HTTPException(401, "Invalid directory profile")

    external_id = (profile.get("external_id") or "").strip() or None
    user: User | None = None

    # Matching LDAP on external_id too means a user renamed or moved in AD is
    # still recognised at login instead of colliding with their own row.
    if provider in {"saml", "oidc", "ldap"} and external_id:
        user = (
            (
                await db.execute(
                    select(User).where(
                        User.auth_provider == provider,
                        User.external_id == external_id,
                    )
                )
            )
            .scalars()
            .first()
        )

    if user is None:
        by_username = await find_user_by_username_ci(db, username)
        if by_username is not None:
            existing_provider = by_username.auth_provider or "local"
            if existing_provider != provider:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Username '{username}' is already in use by a {existing_provider} account. "
                        "Refusing cross-provider account takeover."
                    ),
                )
            # Adoption by username exists to backfill external_id on rows that
            # predate it. A row already bound to a *different* directory
            # principal is not that: taking it over would hand this login the
            # other person's roles, budget, chats and groups, and the write
            # below would replace their external_id so they could never sign in
            # again. The username claim is not always the IdP's to guarantee -
            # the OIDC fallback chain ends at ``email``, which several IdPs let
            # the account holder edit - so this has to be refused here.
            existing_external_id = (by_username.external_id or "").strip()
            if existing_external_id and existing_external_id != external_id:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Username '{username}' is already bound to a different {provider} account. "
                        "Refusing account takeover."
                    ),
                )
            user = by_username

    if user and user.deleted_at is not None:
        raise HTTPException(status_code=401, detail="Account removed")

    mapped = map_ldap_profile(profile) if provider == "ldap" else profile
    if not user:
        user = User(username=username, auth_provider=provider)
        db.add(user)
    # ``users.email`` is unique. Writing a directory address that another row
    # already holds used to raise IntegrityError here and turn a login into a
    # 500; keep the account's current address and let an admin resolve it.
    new_email = (mapped.get("email") or "").strip()
    if new_email and (user.email or "").strip().lower() != new_email.lower():
        clash_stmt = select(User).where(func.lower(User.email) == new_email.lower())
        if user.id is not None:
            clash_stmt = clash_stmt.where(User.id != user.id)
        clash = (await db.execute(clash_stmt)).scalars().first()
        if clash is None:
            user.email = new_email
        else:
            logger.warning(
                "Directory login for '%s': address %s is held by '%s'; keeping existing address",
                username,
                new_email,
                clash.username,
            )
    user.display_name = mapped.get("display_name") or user.display_name
    for field in ("company", "job_title", "department", "office", "reporting_to"):
        val = mapped.get(field)
        if val is not None and str(val).strip():
            setattr(user, field, str(val).strip())
    if mapped.get("external_id"):
        user.external_id = mapped.get("external_id")
    user.auth_provider = provider
    await db.commit()
    await db.refresh(user)
    await ensure_user_chat_store(db, user.id)
    return user
