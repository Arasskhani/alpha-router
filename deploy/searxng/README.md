# Local SearXNG (Compose profile)

Optional metasearch for Alpharouter **Web Search**. The app already supports the
`searxng` provider; this folder supplies settings and documents wiring.

## Start

```bash
# From repo root; SEARXNG_SECRET optional (edit settings.yml secret_key for production).
docker compose --profile searxng up -d searxng
```

Browser UI: `http://127.0.0.1:8888` (or `SEARXNG_PORT` from `.env`).

## Alpharouter `.env` (Docker stack)

Set for the **alpha-router** container to reach `http://searxng:8080`:

```env
ALLOW_SSRF_PRIVATE_RANGES=false
SSRF_TRUSTED_INTERNAL_HOSTS=searxng
```

This lets only the `searxng` hostname resolve to a private address; every other
private, loopback and cloud-metadata target stays blocked. Do not turn on
`ALLOW_SSRF_PRIVATE_RANGES` for SearXNG.

## Admin connection

**Optional seed (same DB as the running stack):** copy the script into the container
and run it, or pipe from the host:

```bash
docker compose exec -T alpha-router python - < backend/scripts/seed_local_searxng_connection.py
```

Requires `SSRF_TRUSTED_INTERNAL_HOSTS=searxng` in `.env` and `docker compose up -d alpha-router`.

**Manual (UI):**

1. **Admin → Connections → Web search** → add connection:
   - Service: **SearXNG (self-hosted)**
   - Address: `http://searxng:8080`
   - Priority: `1`, price `0`, trust **Internal** (optional)
2. **Test** on the connection or **Admin → Web search**.
3. Turn off **DuckDuckGo fallback** if you want SearXNG only.
4. **Admin → Chat tools** / group ACL: allow **Web search** for your users.

## Chat E2E

Enable **Web search** in the composer; use a model that supports tool/function
calling. Ask something that needs current information; the model should call
`web_search` and show sources.

## Smoke checks

```bash
# JSON from the host
curl -sS "http://127.0.0.1:8888/search?q=alpharouter&format=json" | head -c 400

# From the app container (profile must be running)
docker compose exec alpha-router python -c "import urllib.request; r=urllib.request.urlopen('http://searxng:8080/search?q=test&format=json', timeout=15); print(r.read()[:300])"
```

If JSON returns 403, ensure `json` is listed under `search.formats` in
`settings.yml` and restart the `searxng` container.