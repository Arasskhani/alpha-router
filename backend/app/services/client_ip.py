"""Trusted-proxy-aware client IP resolution."""

from __future__ import annotations

import ipaddress
import socket
import struct
from collections.abc import Iterable
from pathlib import Path

from fastapi import Request

from app.config import get_settings

DEFAULT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128"
#: Everything ``ip_is_loopback`` answers True for. Always trusted as a hop.
LOOPBACK_CIDRS = "127.0.0.0/8,::1/128"
PROC_NET_ROUTE = Path("/proc/net/route")

_gateway_networks: list[ipaddress._BaseNetwork] | None = None


def parse_cidrs(raw: str | None) -> list[ipaddress._BaseNetwork]:
    networks: list[ipaddress._BaseNetwork] = []
    for part in (raw or "").split(","):
        token = part.strip()
        if not token:
            continue
        try:
            networks.append(ipaddress.ip_network(token, strict=False))
        except ValueError:
            continue
    return networks


def canonical_ip(value: str | None) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    raw = (value or "").strip()
    if not raw:
        return None
    if raw.startswith("[") and raw.endswith("]") and raw.count(":") >= 2:
        raw = raw[1:-1]
    if "%" in raw:
        raw = raw.split("%", 1)[0]
    try:
        addr = ipaddress.ip_address(raw)
    except ValueError:
        return None
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        return addr.ipv4_mapped
    return addr


def ip_in_networks(
    addr: ipaddress.IPv4Address | ipaddress.IPv6Address,
    networks: Iterable[ipaddress._BaseNetwork],
) -> bool:
    return any(addr in network for network in networks)


def _parse_proc_route_gateways(text: str) -> list[ipaddress.IPv4Address]:
    """Return default-route gateways from /proc/net/route content."""
    gateways: list[ipaddress.IPv4Address] = []
    for line in text.splitlines()[1:]:
        fields = line.split()
        if len(fields) < 3 or fields[0] == "lo":
            continue
        if fields[1] != "00000000":
            continue
        try:
            packed = struct.pack("<L", int(fields[2], 16))
        except (ValueError, struct.error):
            continue
        addr = ipaddress.ip_address(socket.inet_ntoa(packed))
        if not addr.is_unspecified and addr not in gateways:
            gateways.append(addr)
    return gateways


def local_gateway_networks() -> list[ipaddress._BaseNetwork]:
    """Default-route gateway addresses of this container, cached per process.

    Docker SNATs traffic that reaches a published port from the host itself
    (which is how the host-network TLS edge reaches the app) to the bridge
    gateway address. Trusting that single address is what lets X-Forwarded-For
    from the edge be honoured, while traffic routed in from outside keeps its
    real source address and stays untrusted.
    """
    global _gateway_networks
    if _gateway_networks is not None:
        return _gateway_networks
    networks: list[ipaddress._BaseNetwork] = []
    try:
        text = PROC_NET_ROUTE.read_text(encoding="ascii", errors="ignore")
    except OSError:
        text = ""
    for addr in _parse_proc_route_gateways(text):
        networks.append(ipaddress.ip_network(f"{addr}/32"))
    _gateway_networks = networks
    return networks


def reset_gateway_cache() -> None:
    global _gateway_networks
    _gateway_networks = None


def trusted_proxy_networks(raw: str | None = None) -> list[ipaddress._BaseNetwork]:
    """Hops ``resolve_client_ip`` will skip when walking X-Forwarded-For.

    The whole loopback range is always in here, and that is not cosmetic. The
    admin IP allowlist auto-passes any address ``ip_is_loopback`` accepts, which
    is all of 127.0.0.0/8, while the configured trust set was only
    ``127.0.0.1/32``. So ``X-Forwarded-For: 127.0.0.2`` was not skipped as a
    proxy hop - it was accepted as the client - and then waved through the
    allowlist. Any request whose direct peer is a trusted proxy could set that
    header and defeat enforce mode on the whole admin surface.

    The two definitions have to be the same set. Widening the trust set is the
    safe direction: a loopback address inside X-Forwarded-For was either put
    there by a proxy on this host or forged, and in both cases it is not the
    client.
    """

    settings = get_settings()
    value = raw if raw is not None else getattr(settings, "trusted_proxy_cidrs", DEFAULT_TRUSTED_PROXY_CIDRS)
    networks = parse_cidrs(value)
    if not networks:
        networks = parse_cidrs(DEFAULT_TRUSTED_PROXY_CIDRS)
    for network in parse_cidrs(LOOPBACK_CIDRS):
        if network not in networks:
            networks.append(network)
    if gateway_trust_mode() == "always":
        for network in local_gateway_networks():
            if network not in networks:
                networks.append(network)
    return networks


_TRUE = frozenset({"1", "true", "yes", "on"})
_FALSE = frozenset({"0", "false", "no", "off", ""})


def gateway_trust_mode() -> str:
    """How far the container's default gateway is trusted to forward a client address.

    ``never``: forwarded headers from the gateway are ignored.
    ``edge``: only a request carrying the bundled TLS edge's secret counts as
    forwarded; anything else reaching port 8080 through the gateway (Docker
    Desktop, rootless Docker, the userland proxy) is taken at its own address.
    ``always``: any request from the gateway - for a reverse proxy of your own
    on the same host, which cannot send the edge's secret.

    ``TRUST_LOCAL_GATEWAY_PROXY=auto`` (the default) is ``edge``. The older
    ``true`` is ``always`` only while the bundled edge is off; once it is on,
    the edge proves itself with the secret, so ``true`` means ``edge`` too.
    """
    from app.services.edge_proxy_secret import edge_enabled

    raw = getattr(get_settings(), "trust_local_gateway_proxy", "auto")
    value = ("true" if raw else "false") if isinstance(raw, bool) else str(raw).strip().lower()
    if value in _FALSE:
        return "never"
    if value in _TRUE:
        return "edge" if edge_enabled() else "always"
    return "edge"


def peer_ip(request: Request) -> str | None:
    if request.client and request.client.host:
        addr = canonical_ip(request.client.host)
        return str(addr) if addr else request.client.host[:64]
    return None


def resolve_client_ip(request: Request, *, trusted_cidrs: str | None = None) -> str | None:
    """Return the client IP, trusting X-Forwarded-For only from known proxies.

    Walks XFF right-to-left and skips hops that are themselves trusted proxies.
    When the direct peer is not trusted, forwarded headers are ignored.
    """
    peer = canonical_ip(request.client.host if request.client else None)
    if peer is None:
        return None
    trusted = trusted_proxy_networks(trusted_cidrs)
    if not ip_in_networks(peer, trusted) and gateway_trust_mode() == "edge":
        from app.services.edge_proxy_secret import (
            edge_applied_state,
            edge_enabled,
            request_carries_edge_secret,
        )

        gateway = local_gateway_networks()
        # While the edge has not yet applied a config that sends the secret (the
        # first seconds after an upgrade or a change), its requests lack it; they
        # are still taken as forwarded rather than attributing every HTTPS client
        # to the gateway, which would lock administrators out of an allowlist.
        transitioning = edge_enabled() and edge_applied_state() is None
        if ip_in_networks(peer, gateway) and (transitioning or request_carries_edge_secret(request.headers)):
            trusted = [*trusted, *gateway]
    if not ip_in_networks(peer, trusted):
        return str(peer)

    forwarded = request.headers.get("x-forwarded-for") or ""
    hops = [canonical_ip(part) for part in forwarded.split(",")]
    hops = [hop for hop in hops if hop is not None]
    for hop in reversed(hops):
        if not ip_in_networks(hop, trusted):
            return str(hop)
    return str(peer)


def ip_is_loopback(value: str | None) -> bool:
    addr = canonical_ip(value)
    return bool(addr and addr.is_loopback)
