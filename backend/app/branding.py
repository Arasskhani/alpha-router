"""Canonical product identity shared across backend surfaces."""

PRODUCT_NAME = "Alpharouter"
PRODUCT_TOKEN = "AlphaRouter"
PRODUCT_SLUG = "alpha-router"
PRODUCT_SNAKE = "alpha_router"
TRADEMARK_SYMBOL = "™"
TRADEMARK_OWNER = "Majid Arasskhani"
PRODUCT_NAME_MARKED = f"{PRODUCT_NAME}{TRADEMARK_SYMBOL}"
DEFAULT_ADMIN_EMAIL = "alpharouter@alpharouter.net"

APPLICATION_TITLE = f"{PRODUCT_NAME} Organizational AI Platform"
CHAT_CLIENT_APP = f"{PRODUCT_NAME} Chat"
#: Request logs name the browser extension's turns apart from the web app's.
EXTENSION_CLIENT_APP = f"{PRODUCT_NAME} Extension"
DESKTOP_CLIENT_APP = f"{PRODUCT_NAME} Desktop"
INTERNAL_DOMAIN = f"{PRODUCT_SLUG}.local"
LOGGER_NAMESPACE = PRODUCT_SNAKE
OUTBOUND_USER_AGENT = f"{PRODUCT_TOKEN}/1.0 (+https://{INTERNAL_DOMAIN})"

SESSION_COOKIE_NAME = f"{PRODUCT_SNAKE}_session"
CSRF_COOKIE_NAME = f"{PRODUCT_SNAKE}_csrf"
OIDC_STATE_COOKIE_NAME = f"{PRODUCT_SNAKE}_oidc_state"

API_KEY_PREFIX = f"{PRODUCT_SNAKE}_"
GATEWAY_MASTER_KEY_PREFIX = f"sk-{PRODUCT_SLUG}-"
GATEWAY_MASTER_KEY_DEFAULT = f"{GATEWAY_MASTER_KEY_PREFIX}master"

REPLACE_MESSAGES_HEADER = "X-Alpha-Router-Replace-Messages"
