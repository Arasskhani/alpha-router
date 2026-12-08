# Alpharouter™

**One route. Every model.**

Alpharouter™ is an organizational AI control plane with a built-in web UI. It
sits between your people (and optional external tools) and upstream LLM
providers such as OpenRouter, OpenAI, Anthropic, Google, and xAI. One platform
enforces budgets, RBAC, quotas, retention, and audit logging while serving
chat, media, activity, and an OpenAI-compatible gateway.

The platform provides three surfaces in a single FastAPI process:

- **User app** (`/app`) — chat, specialist Agents, media library, and personal
  activity
- **Admin panel** (`/admin`) — identity, access, budgets, providers, models,
  reports, operations, storage, Agents, Knowledge, and evaluations
- **OpenAI-compatible gateway** (`/v1`) — Bearer-key access for IDEs, scripts,
  and automation

Alpharouter is OS-independent. Develop on any host with Docker available, and
run the same Compose stack on Linux or any other Docker-capable environment.

## Features

- **Chat** — streaming conversations, attachments, prompt queue, private mode,
  and import/export
- **Specialist Agents** — five seeded domain Agents (IT, HR, Legal, Finance,
  Marketing) with Knowledge Bases, ACL, maker-checker approvals, and evaluation
  publish gates
- **Chat tools** — web search the model drives itself (Brave, Tavily, Google
  Programmable Search, SearXNG or DuckDuckGo, with sources under the answer),
  web fetch (SSRF-guarded), image generation, video generation, speech, and
  Code Interpreter
- **Code Interpreter** — networkless disposable containers, measured
  per-model compatibility, Redis admission leases, and cancel-on-Stop
- **Browser extension** — Alpharouter in Chrome and Edge: chat in the side
  panel, questions about the page in front of you, and an agent that works in
  your own tabs under admin-set rules (see below)
- **Media** — uploads and generated files (images, video, sandbox artifacts)
  with ACL, quotas, and HTTP Range for video
- **Identity** — local accounts with optional TOTP, plus LDAP/Active Directory,
  SAML 2.0, and OIDC
- **Spend control** — plans, monthly user budgets with reservation/settle,
  admin-issued gateway key credits, and personal API keys that debit the
  user’s plan
- **Governance** — RBAC menus, model Public/Private ACL, retention, API logs,
  Activity exports, and Prometheus metrics
- **Guardrails** — administrator-defined rules (RE2 patterns, word and domain
  lists, a library of common identifiers and keys) that block, mask or route
  what chat, files, the extension, the Gateway and the web tools send to
  models, with monitor mode, events and alerts
- **Support tickets** — people open tickets with screenshots from **Support**;
  staff answer them in **Admin → Tickets** (queue, assignment, internal notes,
  auto-close, an Overview, three reports), with a built-in Support role
- **Exchange mailboxes** — people who sign in with Active Directory connect
  their own on-premises Exchange 2019 / SE mailbox (and the mailboxes they
  have Full Access to) under **Connections**; the chat reads, searches,
  summarises, drafts and finds meeting times, never sends on its own, and
  toasts tell people about emails that need their action
- **Knowledge** — document review, ClamAV malware scan, parser sandbox, Qdrant
  indexing, and citation-backed retrieval

## Quick start with Docker

### New Ubuntu Server (`install.sh`)

Use this only on an empty host. It installs git, curl, Docker Engine, and
Compose, clones GitHub if needed, writes `.env` and
`docker-compose.override.yml` (docker.sock GID for Code Interpreter), and
starts the stack.

```bash
curl -fsSL https://raw.githubusercontent.com/Arasskhani/alpha-router/main/scripts/install.sh | sudo bash
```

Or from a checkout (still installs missing host packages):

```bash
sudo ./scripts/install.sh --prod
```

Development mode:

```bash
sudo ./scripts/install.sh --dev
```

Default clone path is `/opt/alpha-router`. Override with
`ALPHAROUTER_HOME=/home/alpha/alpha-router`.

When it clones, `install.sh` checks out the newest release tag (`vX.Y.Z`)
rather than the tip of `main`, so a fresh host runs code that was actually
released. `ALPHAROUTER_GIT_REF=main` (or any branch or tag) overrides it; if
the repository has no release tag yet, it falls back to `main` and says so.
A host installed this way sits on a detached HEAD at that tag, and
`upgrade.sh` moves it to the next *release* — it never fast-forwards a pinned
host onto `main`.

After CI publishes images:

```bash
# In .env: ALPHAROUTER_REGISTRY=registry.gitlab.com/your-group/alpha-router
sudo ./scripts/install.sh --from-registry --image-tag latest
```

`install.sh` has a hard lock: it exits immediately if `.env`,
`docker-compose.override.yml`, `.alpharouter-installed`, named data volumes,
or `alpha-router-*` containers already exist. There is no confirmation prompt
and no override. Use `upgrade.sh` on a live host.

### Existing server with data (`upgrade.sh`)

Use this on a live host that already has `.env` and user data. It never
removes volumes and never runs `docker compose down -v`.

```bash
cd /path/to/alpha-router
./scripts/upgrade.sh --prod
```

Skip image rebuild (keeps current images, refreshes override and starts):

```bash
./scripts/upgrade.sh --prod --skip-build
```

`upgrade.sh` fast-forwards git when the tree is a clone, merges new
`.env.example` keys without overwriting secrets, rewrites
`docker-compose.override.yml`, then `docker compose up`.

Production guard check only:

```bash
./scripts/preflight-prod.sh
```

### Backup, restore and rollback

`upgrade.sh` takes a snapshot before it rebuilds or migrates anything
(`scripts/backup.sh --consistent`, written to `./backups/<timestamp>/`, last
7 kept) and tags the images that were running as `<image>:prev`. Snapshots
hold a `pg_dump` of the database, the Qdrant / SeaweedFS / TLS volumes, `.env`
and a `MANIFEST` with the git commit and image ids.

```bash
./scripts/backup.sh                       # on-demand, online (no downtime)
./scripts/backup.sh --consistent          # stops qdrant/seaweedfs during the copy
BACKUP_DIR=/mnt/backups ./scripts/backup.sh

./scripts/restore.sh 20260914103000                    # database + volumes
./scripts/restore.sh 20260914103000 --previous-images  # roll back a bad upgrade
./scripts/restore.sh 20260914103000 --with-env         # also restore .env
```

Restore stops the stack (volumes are kept), replaces the database contents and
data volumes with the snapshot, and starts the stack again; everything written
after the snapshot is lost. Keep `./backups` (or `BACKUP_DIR`) on separate
storage — it contains `.env` with all secrets. Set `SKIP_BACKUP=1` to upgrade
without a snapshot.

### Manual quick start

```bash
cd alpha-router
cp .env.example .env
docker compose up --build -d
```

Compose builds the code-interpreter image through a one-shot
`alpha-router-sandbox` initializer. Seeing that initializer as `Exited (0)` is
expected; `alpha-router-sandbox-broker` is the long-running service and creates
networkless disposable containers for each execution. No manual sandbox start
is required.

### Local endpoints

| Service | URL |
|---|---|
| UI and API | http://localhost:8080 |
| Health | http://localhost:8080/health |
| PostgreSQL | localhost:5432 (`alpha_router` / `alpha_router`) |
| PgBouncer | localhost:6432 |
| Redis | localhost:6379 |
| Qdrant | http://localhost:6333 |
| SeaweedFS S3 API | http://localhost:8333 |
| SeaweedFS admin UI | http://localhost:23646 |

Bootstrap administrator credentials come from `ADMIN_USERNAME` and
`ADMIN_PASSWORD` in `.env`. Replace every example secret before production use,
including `SECRET_KEY`, `DATA_ENCRYPTION_KEY`, `GATEWAY_MASTER_KEY`,
`SANDBOX_BROKER_TOKEN`, `QDRANT_API_KEY`, database and Redis passwords, and
S3/SeaweedFS credentials.

### Stop the stack

```bash
docker compose down
```

Data volumes are kept by default. To remove them as well:

```bash
docker compose down -v
```

### Follow app logs

```bash
docker compose logs -f alpha-router
```

## Project structure

```text
alpha-router/
├── backend/          FastAPI application, gateway, schedulers, and services
├── frontend/         React and Vite single-page application
│   └── extension/    Chrome and Edge extension (side panel, browser agent)
├── desktop/          Windows desktop app (Tauri 2, WebView2, Dot agent bridge)
├── packages/
│   └── desktop-agent-core/  Shared agent rules for desktop + extension
├── sandbox/          Isolated code-interpreter image
├── sandbox-broker/   Internal Docker sandbox controller
├── deploy/           SeaweedFS support, registry compose overlay
├── scripts/          install.sh (new host), upgrade.sh (existing data)
├── docker-compose.yml
├── Dockerfile
├── LICENSE
└── .env.example
```

## Deployment

Two supported paths:

| Path | When to use | Command |
|------|-------------|---------|
| **New Ubuntu host** | Empty server, no Docker yet | `sudo ./scripts/install.sh --prod` |
| **Existing host with data** | Live `.env` + volumes | `./scripts/upgrade.sh --prod` |
| **Registry pull (new)** | After GitLab CI `publish-images` | `sudo ./scripts/install.sh --from-registry --image-tag TAG` |
| **Registry pull (existing)** | Same, keep data | `./scripts/upgrade.sh --from-registry --image-tag TAG` |

**Source bundle** (minimum files to copy):

`docker-compose.yml`, `Dockerfile`, `.env.example`, `backend/`, `frontend/`
(including `package-lock.json`), `sandbox/`, `sandbox-broker/`, `deploy/`,
`scripts/`.

**Registry bundle** (lighter; no app source required):

`docker-compose.yml`, `deploy/docker-compose.registry.yml`,
`deploy/seaweedfs/`, `.env.example`, `scripts/`.

Set `ALPHAROUTER_REGISTRY` in `.env` to your registry path (for GitLab,
`$CI_REGISTRY_IMAGE`). Optional `REGISTRY_USER` / `REGISTRY_PASSWORD` for
`docker login` during install.

`--prod` generates strong secrets and runs the production guard preflight.
For public HTTPS deployments, either place your own reverse proxy in front of
`:8080` and set `FRONTEND_URL`, `API_PUBLIC_URL`, and `ENABLE_HSTS`, or upload a
certificate in **Admin → Security → Security Settings** to enable the bundled
TLS edge on port 443 (or another port). After HTTPS is confirmed, set
`ALPHAROUTER_HTTP_BIND=127.0.0.1` so clients cannot skip the edge.

The bundled edge (`alpha-router-edge`) runs on the host network and reaches the
app through its published port, so Docker rewrites the source address to the
bridge gateway. The edge also sends a secret it shares with the app, and with
`TRUST_LOCAL_GATEWAY_PROXY=auto` (the default) only requests carrying it are
taken as forwarded, so `X-Forwarded-For` from the edge is honoured while a client
that reaches port 8080 directly cannot forge one. Once HTTPS is on, such a
client is redirected to HTTPS (`HTTP_DIRECT_ACCESS=redirect`, the default). Add
`TRUSTED_PROXY_CIDRS` entries only for an external reverse proxy, and confirm the
detected address in **Admin → Security → Security Settings → Admin IP
Restrictions** before switching the allowlist to enforce.

Machine-specific files (never commit): `.env`, `docker-compose.override.yml`.

## Configuration

Copy `.env.example` to `.env`. Important groups include:

- **Database and cache** — `DATABASE_URL`, optional `DATABASE_READ_URL`, pool
  limits, worker count, rate limits, and `REDIS_URL`
- **Authentication** — local accounts plus optional LDAP, SAML, OIDC, and TOTP
- **Storage** — SeaweedFS through its S3-compatible API using `S3_*` settings
- **Gateway** — `GATEWAY_MASTER_KEY`, administrator-issued `alpha_router_...`
  keys, and user-created personal API keys
- **Public URLs** — `API_PUBLIC_URL` and `FRONTEND_URL`
- **Security** — `TRUSTED_PROXY_CIDRS`, `TRUST_LOCAL_GATEWAY_PROXY`,
  `ALPHAROUTER_HTTP_BIND`, in-product HTTPS (Admin → Security Settings), and
  optional admin IP allowlist
- **Sandbox** — broker URL, token, timeout, and resource limits
- **Agents & Knowledge** — Qdrant, ClamAV, worker, retrieval, evaluation,
  and observability

For production, set `ENVIRONMENT=production` and keep
`PRODUCTION_GUARD_MODE=hard-fail`.

### Agents & Knowledge

Create Agents in **Admin → Agents & Knowledge → Agent Studio**. There is no
built-in system Agent seed: every Agent, Knowledge Base, binding, and evaluation
dataset is operator-owned. Publish immutable versions after maker-checker review,
bind only approved Knowledge releases, and gate production with evaluation when
your policy requires it.

Operational endpoints:

- `GET /health` and `GET /ready` — process and dependency health
- `GET /metrics` — bounded Prometheus metrics (Bearer-protected in production)
- `/admin/agents`, `/admin/knowledge`, `/admin/agent-evaluations` — governance
  and quality control surfaces

Use private mode for non-persistent conversations. Private mode disables
sensitive Knowledge retrieval and memory according to Agent policy; it is not a
way to bypass ACL, budget, audit, or provider-egress controls.

### Code Interpreter

Compatibility with the Code Interpreter tool is measured per connection and
model instead of being hardcoded per vendor, so new models need no code change.
A scheduled job probes due models in small claimed batches (Python block →
sandbox execution → artifact → follow-up turn), and real chat turns feed the
same registry. Repeated hard failures such as `MALFORMED_FUNCTION_CALL`
quarantine a model; transient provider errors do not. Verified and blocked
models also shape OpenRouter Auto Router constraints per request.
Administrators can review evidence, probe on demand, or pin a decision from
Admin → Models → Code Interpreter.

Turns use a Redis-backed lease shared by all API workers. The default admission
ceiling is 200 end-to-end turns, with a separate per-user/API-key ceiling.
Requests above capacity are rejected before provider or budget reservation work
with HTTP `429` and `Retry-After`; Redis outages fail closed for this feature.
Operators can lower the live global/per-subject ceilings and Retry-After value
from Admin → Operations; the environment value remains the non-bypassable hard
ceiling.

Sandbox execution is identified by a job ID and supports explicit cancellation,
so Stop terminates the disposable container instead of only abandoning the HTTP
wait. The Docker broker remains the current executor, behind an interface that
can later be replaced by a Kubernetes executor without changing chat behavior.

File count and workspace size are separate controls. Admins can configure files
per upload and Code Interpreter workspace files independently (including 100
small text files), while the broker retains higher hard safety ceilings for
payload bytes, filenames, file count, artifacts, and runtime resources. Inputs
are rejected with an explicit workspace-limit error rather than silently
truncated.

Workspace and artifact filenames may use any script, so a generated
`report.pdf` (or the same name in another language) keeps its original
spelling through the sandbox, Media, and the download header. The shared
policy in `backend/app/sandbox/filenames.py` (mirrored in `sandbox/runner.py`)
rejects only path separators, control characters, BiDi and zero-width
formatting characters that disguise the real extension, hidden or
argument-looking names, and names over the character/UTF-8 byte budget. What a
file is allowed to be is still decided by the extension allowlist and the
per-artifact content validation.

### Image, video, and speech

Chat Tools can enable **image generation**, **video generation**, and **speech**
when the selected model and Connection support them. Image and video jobs reuse
the same auth, budget hold, SSRF, and media ACL path. Video runs as OpenRouter
async `/videos` work (`POST /api/videos/generate`, poll
`GET /api/videos/jobs/{id}`) for text-to-video and image-to-video (first-frame
reference). Provider polling URLs stay server-side; completed clips are stored
as `MediaAsset` (`kind=video`) and served with HTTP Range support.
Speech is synchronous (`POST /api/speech/generate`) through a provider adapter.
The OpenRouter adapter negotiates the wire format per model: mp3 first, `pcm`
for models that accept nothing else (Gemini TTS), learned from a format refusal
for models it does not know. Raw pcm is stored as WAV, so the stored MIME type
and the reported `format` always match the bytes.

### Support tickets

People open tickets at `/app/support`; staff work them in **Admin → Tickets**
(Overview, queue and Settings). The built-in **Support** role answers, assigns
and closes tickets; settings and deletes are Super Admin only. Screenshots are
checked, scanned by ClamAV, re-encoded as clean PNGs and stored under
`tickets/` in object storage, outside Media quotas. The Admin Guide's Tickets
section has the details.

Operations:

- Migration `d9f1b3c5e7a9` creates the ticket tables; the `db-init` service
  (`python -m app.migrate`) applies it on start, as for every revision.
- Ticket messages with screenshots have a request ceiling of their own:
  108 MiB (10 images of up to 10 MB, plus the multipart margin), in the app
  and in a dedicated location of the bundled TLS edge's nginx
  (`api/support/tickets`, `api/support/tickets/<id>/messages` and
  `api/admin/tickets/<id>/messages`). An edge conf rendered before that
  location existed is rendered again. A reverse proxy of your own in front of
  `:8080` needs the same `client_max_body_size` for those paths.
- Two scheduler jobs: `ticket_lifecycle` every 15 minutes (auto-close, closing
  resolved tickets after the reopen window, unassigning people who can no
  longer work tickets) and `ticket_retention` nightly at 04:50 server time
  (closed tickets past the retention setting).
- Ticket emails go through the SMTP Server settings; their links use
  `FRONTEND_URL`.

### Exchange mailboxes (EWS)

People who sign in with Active Directory connect their own mailbox on an
on-premises Exchange Server 2019 or SE under **Connections** (profile menu),
with their AD password over EWS (NTLM, HTTPS). The chat then gets mail tools —
search, read, draft (new, reply, reply all, forward), find people, find a
free meeting time — but no send tool: drafts are saved in the mailbox and the
person sends them from **Review & send**. Administrators configure it in
**Admin → Integrations → Exchange EWS** (off by default); only a Super Admin
can change where passwords are sent. The Admin Guide's Exchange EWS section
has the details, including what the Exchange administrator must set up.

Operations:

- New Python dependency `exchangelib` (in `backend/requirements.txt` and the
  hashed lock); the image build installs it.
- Migration `e1a3c5f7b9d2` creates the mail tables (connections, their
  mailboxes, item references, drafts, action items); `db-init` applies it.
- Passwords are encrypted with `DATA_ENCRYPTION_KEY`; rotating that key means
  everyone types their password again.
- Two scheduler jobs: `mail_needs_action` every minute (each connection
  checked every few minutes for emails needing action) and `mail_retention`
  nightly at 04:55 server time.
- The app server must reach `https://<mail host>/EWS/Exchange.asmx` and
  `/autodiscover/autodiscover.xml` directly over TLS (no SSL offloading in
  between: Exchange's Extended Protection refuses it). With an outbound proxy,
  put the mail host in `NO_PROXY`. Requests carry the User-Agent
  `Alpharouter-EWS/1.0`, for an EWS application allow list.

## Browser extension

Each installation builds and signs its own copy of the extension, and a copy
works only with the server it came from. People download it from **Settings →
Browser extension** and load it unpacked; the panel tells them when a newer
package is available.

Administrators manage it at **Admin → Chat experience → Browser Extension**
(`/admin/browser-extension`): the organisation on/off switch, the sites the
agent may read and the sites it may never act on, which models may receive
page content and screenshots, full control, the agent's limits and modes, and
which approvals it always asks for. Two operations sit on the same page for an
incident — **Stop all agent runs now** and **Disconnect all browsers**. Who may
use the extension, its agent and full control stays on **Chat Tools**
(`browser_extension`, `browser_agent`, `browser_control`); the last two are
granted to nobody by default.

With full control on, the agent attaches Chrome's debugger for the length of a
run to use real mouse and keyboard input and take screenshots. Chrome shows its
"started debugging this browser" bar throughout, a cursor and a glow show what
the agent is doing, and the deterministic rules in the extension - not the
model - decide what each action may touch. Purchases, account creation, card
and ID numbers, permanent deletions, executable downloads, trades, CAPTCHAs and
passwords are refused in every mode. Screenshots and page text are never
stored; `page_context`, `agent_step` and `agent_task` rows in Admin Logs record
what happened without recording contents.

## Windows desktop app

The Tauri client in `desktop/` loads your server at `{baseUrl}/app` with the same
sign-in as the browser (WebView2 cookie jar). First launch asks for the server
address and checks `GET /health`.

Users connect the Dot agent from the app via **Settings → Desktop** and
`/desktop/connect` (`alpharouter://connected`, PKCE). Administrators manage limits at
**Admin → Desktop App** (`/admin/desktop-agent`) and grant tools on **Chat Tools**
(`desktop_app`, `desktop_agent`, `desktop_control`). The native bridge exposes
screenshots, input, workspace file tools, and terminal runs to the agent loop.

Windows users install the **`Alpharouter-*-setup.exe`** wizard (NSIS); see [desktop/INSTALL-fa.md](desktop/INSTALL-fa.md) and [desktop/README.md](desktop/README.md) to build it.

## External clients

Alpharouter exposes `/v1` for clients that use the OpenAI API contract.
Chat completions are streaming-first: `POST /v1/chat/completions` requires
`stream=true`. Also available: `GET /v1/models` and `POST /v1/embeddings`.

- **Base URL:** `http://<alpha-router-host>:8080/v1`
- **Header:** `Authorization: Bearer <key>`

Two key types (plus an optional master key):

| Key | Created in | Spend | Typical use |
|---|---|---|---|
| Gateway API key (`alpha_router_...`) | Admin → API Keys | That key’s credit pool | Shared integrations, service accounts |
| Personal API key | Settings → API Key | The user’s monthly plan budget | One key per user for IDEs and scripts |
| Gateway master key | `GATEWAY_MASTER_KEY` in `.env` | The `gateway-service` account plan | Break-glass / platform automation |

Personal keys are self-service: one active key per user, shown in plaintext
only at creation, and visible in Activity and admin logs. Revoke before
rotating. Gateway keys may add connection and model allowlists; they inherit
the owner’s Public/Private catalog ACL and do not debit the owner’s personal
monthly budget.

Standard routes `/api` and `/v1` remain unchanged.

## Local development

Python 3.12 or newer is required. Prefer the Compose stack above for a full
environment. For a host-side backend/frontend loop:

**Backend:**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt   # Linux CI/Docker use requirements.lock
python -m app.migrate            # schema is owned by Alembic; workers run no DDL
uvicorn app.main:app --reload --port 8080
```

**Frontend in a separate terminal:**

```bash
cd frontend
npm install
npx vite
```

The Vite development server proxies `/api` to `localhost:8080`.

### Local SearXNG (Web Search)

Optional Compose profile for self-hosted search (no Brave/Tavily key):

```bash
docker compose --profile searxng up -d searxng
```

In `.env` set `ALLOW_SSRF_PRIVATE_RANGES=true` so the app can call
`http://searxng:8080`. Add a **Web search** connection in Admin (SearXNG address
`http://searxng:8080`). Details: [deploy/searxng/README.md](deploy/searxng/README.md).

## Tests and quality gates

```bash
cd backend
pytest                      # native async tests; fixtures in tests/conftest.py
ruff check . && ruff format --check .
../scripts/mypy-check.sh    # type errors not in mypy-baseline.txt fail
```

```bash
cd frontend
npm run lint && npm run knip
npm test
npm run build
```

See `CONTRIBUTING.md` for the full list of gates, the commit-message format and
`pre-commit install` — the hooks run the same tools CI runs.

Final release verification also validates the resolved Compose model:

```bash
docker compose config --quiet
```

With a running, production-like stack and a scoped API key, run the
privacy-safe Agent gateway load gate. It sets `private_mode=true`,
`persist_chat=false`, never prints prompts/keys/response bodies, and exits
non-zero when the configured error-rate or P95 threshold fails:

```bash
cd backend
export ALPHAROUTER_API_KEY="alpha_router_..."
python tests/load/agent_gateway_load.py \
  --agent it-helpdesk \
  --model openrouter/auto \
  --concurrency 20 \
  --duration-seconds 60
```

Before production sign-off, also verify a denied Agent/Knowledge ACL, a revoked
document, an insufficient-evidence abstention, a prompt-injection case, stream
cancellation, dependency failure/recovery, and rollback to an evaluated version.

## In-app documentation

After login, documentation is available at:

- **Admin Guide:** `/admin/docs`
- **User Manual:** `/app/manual` or `/admin/manual`

## CI

`.gitlab-ci.yml` runs backend tests, frontend tests and production builds,
dependency audits, and container-image scanning.

## License

Alpharouter is released under the [MIT License](LICENSE); that file is the
authoritative version. Use, modification and redistribution are permitted,
commercially included. If you redistribute Alpharouter — modified or not, as
source or inside an image — keep the copyright notice and the licence text
with it. That is the whole obligation.

**Third-party components.** MIT covers this code, not the stack it runs on. A
deployment also runs PostgreSQL, Redis, Qdrant, SeaweedFS, nginx, ClamAV and
the dependencies declared in `requirements.txt` and `package.json`. Each keeps
its own licence. The copyleft ones fall in two groups. ClamAV (GPL) runs as
its own container and is never linked into Alpharouter. Two libraries under
the *Lesser* GPL — `ldap3` in the API and `python-bidi` in the code sandbox —
are linked in, unmodified; the LGPL permits that provided the licence text
ships and the source is named, which [NOTICE](NOTICE) and the `licenses/`
directory do. Redis is pinned to the 7.2 line because later releases are not
open-source licensed. The full inventory, with every licence text, is in
`NOTICE`; a CI job checks it against the installed dependencies on every
pipeline. Operating the stack puts no licence obligation on code you write
against it.

**Your data.** Prompts, uploaded documents, and the images, video and audio
generated through the platform belong to your organization. Alpharouter claims
nothing in them and sends nothing anywhere except to the providers you
configure. What a given model may be asked to produce, and how its output may
be used, is governed by your agreement with that provider.

**Alpharouter™**, Alpha Router, AlphaRouter, and the product logos are
trademarks of Majid Arasskhani. The MIT License does not grant trademark
rights: a published fork needs its own name and its own visual identity, and a
variant of the marks is the same infringement as a copy. Renaming a fork does
not transfer authorship either — the copyright notice travels with the code.
See [TRADEMARK.md](TRADEMARK.md) and [NOTICE](NOTICE).

This section is a summary in plain terms, not legal advice; `LICENSE` and
`TRADEMARK.md` govern where they differ.

Copyright © 2026 Majid Arasskhani.

Designed and developed by Majid Arasskhani.
Contact: Majid.Arasskhani@Gmail.com
