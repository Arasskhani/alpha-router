"""Idempotent dev helper: register docker-compose SearXNG as a web search connection.

Run from repo root (uses the running alpha-router container DB settings):

  docker compose exec alpha-router python -c "
import runpy; runpy.run_path('/dev/stdin')
" < backend/scripts/seed_local_searxng_connection.py

Or from backend/ with local Python and DATABASE_URL pointed at the stack.
"""

from __future__ import annotations

import asyncio
import os
import sys

BASE_URL = (os.environ.get("SEARXNG_CONNECTION_URL") or "http://searxng:8080").strip()
NAME = os.environ.get("SEARXNG_CONNECTION_NAME") or "Local SearXNG"


async def main() -> int:
    from sqlalchemy import select

    from app.database import AsyncSessionLocal
    from app.models.connection import Connection
    from app.services.connection_kinds import CONNECTION_KIND_WEB_SEARCH
    from app.services.web_search_providers import run_search
    from app.services.web_search_service import connection_target

    async with AsyncSessionLocal() as db:
        row = (
            await db.execute(
                select(Connection).where(
                    Connection.kind == CONNECTION_KIND_WEB_SEARCH,
                    Connection.provider_type == "searxng",
                    Connection.base_url == BASE_URL,
                )
            )
        ).scalar_one_or_none()
        if row is None:
            row = Connection(
                name=NAME,
                kind=CONNECTION_KIND_WEB_SEARCH,
                provider_type="searxng",
                api_key_encrypted="",
                base_url=BASE_URL,
                is_active=True,
                sync_enabled=False,
                priority=1,
                price_per_request_usd=0.0,
                trust_level="internal",
            )
            db.add(row)
            await db.commit()
            await db.refresh(row)
            print(f"Created web search connection id={row.id} name={row.name!r} base_url={BASE_URL}")
        else:
            print(f"Connection already exists id={row.id} base_url={BASE_URL}")

        target = connection_target(row)
        rows = await run_search(target, "alpharouter", 3)
        print(f"Smoke search returned {len(rows)} result(s)")
        if rows:
            print(f"  first: {rows[0].title[:80]!r}")
    return 0


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    raise SystemExit(asyncio.run(main()))