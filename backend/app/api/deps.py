"""FastAPI dependencies for auth and RBAC."""

from collections.abc import Callable

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.security import decode_access_token
from app.database import get_db
from app.models.user import User
from app.services.client_ip import resolve_client_ip
from app.services.extension_access import extension_permitted, refusal_message
from app.services.desktop_access import desktop_permitted as desktop_client_permitted
from app.services.desktop_access import refusal_message as desktop_refusal_message
from app.services.desktop_tokens import (
    DesktopTokenError,
    authenticate as authenticate_desktop,
    is_desktop_access_token,
    needs_touch as desktop_needs_touch,
    schedule_touch as desktop_schedule_touch,
)
from app.services.extension_tokens import (
    ExtensionTokenError,
    is_extension_access_token,
    needs_touch,
    schedule_touch,
)
from app.services.extension_tokens import authenticate as authenticate_extension
from app.services.rbac import (
    MenuKey,
    user_can_access_menu,
    user_can_write_menu,
    user_has_agent_permission,
    user_is_admin_panel,
)
from app.services.user_role_service import get_user_role_slugs

bearer = HTTPBearer(auto_error=False)

#: Everything a browser extension's access token may call, by method and route
#: template. Anything else answers 403 ``extension_scope``: the token stands for
#: a user, but only for what the extension does - chat, its history, and its
#: own endpoints - never for settings, keys or administration.
EXTENSION_SCOPE: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/chat/models"),
        ("POST", "/api/chat/completions"),
        ("POST", "/api/chat/session-title"),
        ("POST", "/api/chat/attachments/process"),
        ("POST", "/api/user/chats/sessions"),
        ("PATCH", "/api/user/chats/sessions/{session_id}"),
        ("POST", "/api/user/chat-sessions/{session_id}/cancel-stream"),
        ("GET", "/api/extension/me"),
        ("POST", "/api/extension/revoke"),
        ("POST", "/api/extension/events"),
        ("POST", "/api/extension/review-action"),
        ("POST", "/api/extension/runs"),
    }
)
#: Open to a connected browser even when the extension is switched off for the
#: user: ``me`` reports it off, and ``revoke`` lets the browser disconnect.
EXTENSION_UNGATED: frozenset[tuple[str, str]] = frozenset(
    {("GET", "/api/extension/me"), ("POST", "/api/extension/revoke")}
)

DESKTOP_SCOPE: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/chat/models"),
        ("POST", "/api/chat/completions"),
        ("POST", "/api/chat/session-title"),
        ("POST", "/api/chat/attachments/process"),
        ("POST", "/api/user/chats/sessions"),
        ("PATCH", "/api/user/chats/sessions/{session_id}"),
        ("POST", "/api/user/chat-sessions/{session_id}/cancel-stream"),
        ("GET", "/api/desktop/me"),
        ("POST", "/api/desktop/revoke"),
        ("POST", "/api/desktop/events"),
        ("POST", "/api/desktop/review-action"),
        ("POST", "/api/desktop/runs"),
    }
)
DESKTOP_UNGATED: frozenset[tuple[str, str]] = frozenset(
    {("GET", "/api/desktop/me"), ("POST", "/api/desktop/revoke")}
)


def _extension_refusal(status_code: int, code: str, message: str) -> HTTPException:
    headers = {"WWW-Authenticate": 'Bearer error="invalid_token"'} if status_code == 401 else None
    return HTTPException(status_code=status_code, detail={"code": code, "message": message}, headers=headers)


def _route_key(request: Request) -> tuple[str, str] | None:
    """The matched route's method and template; None when routing did not say (then nothing is allowed)."""
    path = getattr(request.scope.get("route"), "path", None)
    return (request.method.upper(), path) if isinstance(path, str) and path else None


def _device_refusal(status_code: int, code: str, message: str, *, label: str) -> HTTPException:
    headers = {"WWW-Authenticate": 'Bearer error="invalid_token"'} if status_code == 401 else None
    return HTTPException(status_code=status_code, detail={"code": code, "message": message}, headers=headers)


async def _desktop_user(request: Request, token: str, db: AsyncSession) -> User:
    try:
        found = await authenticate_desktop(db, token)
    except DesktopTokenError as exc:
        raise _device_refusal(401, exc.code, exc.message, label="desktop") from None
    key = _route_key(request)
    if key is None or key not in DESKTOP_SCOPE:
        raise _device_refusal(403, "desktop_scope", "The desktop app cannot use this endpoint.", label="desktop")
    user = found.user
    if key not in DESKTOP_UNGATED:
        if not user.is_active:
            raise _device_refusal(403, "account_disabled", "Your account is disabled.", label="desktop")
        if not await desktop_client_permitted(db, user):
            raise _device_refusal(403, "desktop_not_permitted", await desktop_refusal_message(db), label="desktop")
    session_id = str(found.session.id)
    request.state.desktop_session_id = session_id
    if desktop_needs_touch(found.session):
        desktop_schedule_touch(session_id, ip=resolve_client_ip(request))
    return user


async def _extension_user(request: Request, token: str, db: AsyncSession) -> User:
    """The user behind a browser extension's access token, for the calls it may make."""
    try:
        found = await authenticate_extension(db, token)
    except ExtensionTokenError as exc:
        raise _extension_refusal(401, exc.code, exc.message) from None
    key = _route_key(request)
    if key is None or key not in EXTENSION_SCOPE:
        raise _extension_refusal(403, "extension_scope", "The browser extension cannot use this endpoint.")
    user = found.user
    if key not in EXTENSION_UNGATED:
        if not user.is_active:
            raise _extension_refusal(403, "account_disabled", "Your account is disabled.")
        if not await extension_permitted(db, user):
            # The session stays: turning the extension back on restores it.
            raise _extension_refusal(403, "extension_not_permitted", await refusal_message(db))
    session_id = str(found.session.id)
    request.state.extension_session_id = session_id
    if needs_touch(found.session):
        schedule_touch(session_id, ip=resolve_client_ip(request))
    return user


async def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Resolve user from JWT. Inactive users remain authenticated (read-only chat/media/logs).

    A browser extension's access token (``Authorization: Bearer alpha-router-ext-at-…``)
    takes its own path, whatever the cookie and legacy-bearer settings: it is
    never a JWT, and it is good only for ``EXTENSION_SCOPE``.
    """
    if creds is not None and is_desktop_access_token(creds.credentials):
        return await _desktop_user(request, creds.credentials, db)
    if creds is not None and is_extension_access_token(creds.credentials):
        return await _extension_user(request, creds.credentials, db)
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name) if settings.enable_cookie_auth else None
    if not token and settings.allow_legacy_bearer_auth and creds:
        token = creds.credentials
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    username = payload.get("sub")
    user = (await db.execute(select(User).where(User.username == username))).scalars().first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account removed")
    # Revocation: reject tokens issued before the user's current token_version.
    # Tokens without ``ver`` (issued before this feature) are treated as 0,
    # which matches the default token_version for existing users — so they
    # keep working until the user re-logs in.
    jwt_ver = int(payload.get("ver", 0) or 0)
    if jwt_ver < int(user.token_version or 0):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked, please log in again")
    return user


async def require_active_user(user: User = Depends(get_current_user)) -> User:
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account disabled. You can browse chat history and media, but cannot send new messages.",
        )
    return user


def _forbidden(detail: str = "Admin only") -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


def require_rbac_menu(menu: MenuKey, *, write: bool = False) -> Callable:
    async def _check(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
        slugs = await get_user_role_slugs(db, user.id)
        if not user_is_admin_panel(slugs):
            raise _forbidden()
        if not user.is_active:
            raise _forbidden("User inactive")
        if not user_can_access_menu(slugs, menu):
            raise _forbidden("Insufficient permissions for this menu")
        if write and not user_can_write_menu(slugs, menu):
            raise _forbidden("Read-only role: changes not allowed")
        return user

    return _check


def require_agent_permission(permission: str) -> Callable:
    """Require one action-level permission inside Agents & Knowledge."""

    async def _check(
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        if not user.is_active:
            raise _forbidden("User inactive")
        slugs = await get_user_role_slugs(db, user.id)
        if not user_can_access_menu(slugs, "agents"):
            raise _forbidden("Insufficient permissions for Agents & Knowledge")
        if not user_has_agent_permission(slugs, permission):
            raise _forbidden(f"Missing Agent Platform permission: {permission}")
        return user

    return _check


async def require_admin(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    if not user.is_active:
        raise _forbidden("User inactive")
    slugs = await get_user_role_slugs(db, user.id)
    if not user_is_admin_panel(slugs):
        raise _forbidden()
    return user


async def require_super_admin(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    """Phase 9: gate destructive/rotation operations on the Super Admin role."""
    if not user.is_active:
        raise _forbidden("User inactive")
    slugs = await get_user_role_slugs(db, user.id)
    from app.services.rbac import user_has_super_admin_access

    if not user_has_super_admin_access(slugs):
        raise _forbidden("Super Admin only")
    return user


def _menu_requires(menu: MenuKey) -> tuple[Callable, Callable]:
    return require_rbac_menu(menu), require_rbac_menu(menu, write=True)


#: Menus whose pages contain an access-control editor. Each of them has to be
#: able to *read* the group and role directories to draw one, which is not the
#: same as being allowed to manage groups or roles.
ACL_EDITING_MENUS: tuple[MenuKey, ...] = (
    "users",
    "roles",
    "groups",
    "agents",
    "models",
    "chat_tools",
    "exchange_ews",
)


async def require_acl_directory(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    """Read the group and role directories, for any page that edits an ACL.

    The ACL editor offers a list of groups and a list of roles to grant to. It
    fetched both from endpoints gated on the Groups and Users menus, and
    swallowed the 403 - so an administrator holding, say, only the Chat Tools
    menu saw two empty dropdowns and no explanation, on Agent Studio and
    Knowledge Bases as much as here.

    Widening the read is the smaller evil: these are names and ids the grantee
    is about to be shown anyway, and the alternative is handing every operator
    who can grant anything the permission to manage groups.
    """
    slugs = await get_user_role_slugs(db, user.id)
    if not user_is_admin_panel(slugs):
        raise _forbidden()
    if not user.is_active:
        raise _forbidden("User inactive")
    if not any(user_can_access_menu(slugs, menu) for menu in ACL_EDITING_MENUS):
        raise _forbidden("Insufficient permissions for this menu")
    return user


async def require_role_catalog(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
    """The role catalog, for the Users and Roles screens and every ACL editor."""
    return await require_acl_directory(user=user, db=db)


require_dashboard, require_dashboard_write = _menu_requires("dashboard")
require_chat, require_chat_write = _menu_requires("chat")
require_media, require_media_write = _menu_requires("media")
require_connections, require_connections_write = _menu_requires("connections")
require_models, require_models_write = _menu_requires("models")
require_api_keys, require_api_keys_write = _menu_requires("api_keys")
require_chat_tools, require_chat_tools_write = _menu_requires("chat_tools")
require_memory, require_memory_write = _menu_requires("memory")
require_roles, require_roles_write = _menu_requires("roles")
require_users, require_users_write = _menu_requires("users")
require_deleted_users, require_deleted_users_write = _menu_requires("deleted_users")
require_groups, require_groups_write = _menu_requires("groups")
require_plans, require_plans_write = _menu_requires("plans")
require_authentication, require_authentication_write = _menu_requires("authentication")
require_smtp, require_smtp_write = _menu_requires("smtp")
require_exchange_ews, require_exchange_ews_write = _menu_requires("exchange_ews")
require_storage, require_storage_write = _menu_requires("storage")
require_reports, require_reports_write = _menu_requires("reports")
require_api_logs, require_api_logs_write = _menu_requires("api_logs")
require_sign_in_activity, require_sign_in_activity_write = _menu_requires("sign_in_activity")
require_operations, require_operations_write = _menu_requires("operations")
require_database, require_database_write = _menu_requires("database")
require_agents, require_agents_write = _menu_requires("agents")
require_admin_guide, require_admin_guide_write = _menu_requires("admin_guide")
require_user_manual, require_user_manual_write = _menu_requires("user_manual")
require_security_settings, require_security_settings_write = _menu_requires("security_settings")
require_guardrails, require_guardrails_write = _menu_requires("guardrails")
require_tickets, require_tickets_write = _menu_requires("tickets")

# Backward-compatible category aliases (any menu in the group — prefer menu-specific deps in new code).
from app.services.rbac import MENUS_BY_CATEGORY  # noqa: E402


def require_rbac_category(category: str, *, write: bool = False) -> Callable:
    menus = MENUS_BY_CATEGORY.get(category, ())  # type: ignore[arg-type]

    async def _check(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User:
        slugs = await get_user_role_slugs(db, user.id)
        if not user_is_admin_panel(slugs):
            raise _forbidden()
        if not user.is_active:
            raise _forbidden("User inactive")
        if not any(user_can_access_menu(slugs, menu) for menu in menus):
            raise _forbidden("Insufficient permissions for this section")
        if write and not any(user_can_write_menu(slugs, menu) for menu in menus):
            raise _forbidden("Read-only role: changes not allowed")
        return user

    return _check


require_overview = require_rbac_category("overview")
require_overview_write = require_rbac_category("overview", write=True)
require_models_api = require_rbac_category("models_api")
require_models_api_write = require_rbac_category("models_api", write=True)
require_people_access = require_rbac_category("people_access")
require_people_access_write = require_rbac_category("people_access", write=True)
require_integrations = require_rbac_category("integrations")
require_integrations_write = require_rbac_category("integrations", write=True)
require_data_reports = require_rbac_category("data_reports")
require_data_reports_write = require_rbac_category("data_reports", write=True)
require_developer = require_rbac_category("developer")
require_developer_write = require_rbac_category("developer", write=True)
require_security = require_rbac_category("security")
require_security_write = require_rbac_category("security", write=True)


async def get_bearer_token(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> str:
    """The caller's session JWT, for endpoints that pass it on. Never an extension token."""
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name) if settings.enable_cookie_auth else None
    if not token and settings.allow_legacy_bearer_auth and creds and not is_extension_access_token(creds.credentials):
        token = creds.credentials
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    return token
