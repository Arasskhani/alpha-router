import { ReactNode } from "react";
import AdminArchitectureDiagram from "../../../components/docs/AdminArchitectureDiagram";
import DocsTable from "../../../components/docs/DocsTable";
import { PRODUCT_NAME_MARKED, TRADEMARK_OWNER } from "../../../lib/brand";

export type DocSection = {
  id: string;
  title: string;
  group?: string;
  content: ReactNode;
};

function Code({ children }: { children: string }) {
  return (
    <pre className="docs-code">
      <code>{children}</code>
    </pre>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <div className="docs-callout docs-callout-info">{children}</div>;
}

function Warn({ children }: { children: ReactNode }) {
  return <div className="docs-callout docs-callout-warn">{children}</div>;
}

export const docSections: DocSection[] = [
  // ── Get started ───────────────────────────────────────────────────────────
  {
    id: "introduction",
    title: "Introduction",
    group: "Get started",
    content: (
      <>
        <h1>Admin Guide</h1>
        <p className="docs-lead">
          Alpharouter is an organizational AI control plane. It sits between your employees (and optional external tools) and
          upstream LLM providers, enforcing budgets, roles, quotas, audit logging, and retention — while serving a
          built-in chat app and an OpenAI-compatible gateway.
        </p>
        <p>
          This guide is for operators and administrators. End-user help lives in the in-app{" "}
          <strong>User Manual</strong> (<code>/app/manual</code> or <code>/admin/manual</code>). Do not paste secrets
          into documentation; configure them only in your deployment environment and the admin UI.
        </p>
        <div className="docs-cards">
          <div className="docs-card">
            <h3>Three surfaces</h3>
            <p>
              User app <code>/app/*</code>, admin panel <code>/admin/*</code>, and gateway <code>/v1/*</code> — one
              FastAPI process.
            </p>
          </div>
          <div className="docs-card">
            <h3>Policy &amp; spend</h3>
            <p>Plans, monthly budgets, API-key credits, and per-request reservation before provider traffic.</p>
          </div>
          <div className="docs-card">
            <h3>Visibility</h3>
            <p>Dashboard analytics, Operations, API logs, reports, and activity exports.</p>
          </div>
        </div>
        <DocsTable>
          <thead>
            <tr>
              <th>Section group</th>
              <th>What you will find</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <a href="#requirements">Get started</a>
              </td>
              <td>Hardware &amp; software requirements, architecture, services, deployment overview</td>
            </tr>
            <tr>
              <td>
                <a href="#security-overview">Security</a>
              </td>
              <td>Auth, sessions/CSRF, RBAC, encryption, hardening checklist</td>
            </tr>
            <tr>
              <td>
                <a href="#admin-dashboard">Overview / Models / People / …</a>
              </td>
              <td>
                Every admin menu: purpose, UI actions, and operational notes — including{" "}
                <a href="#admin-activity-scopes">Activity scopes</a>, <a href="#admin-projects">Projects</a>, and gateway API key policies
              </td>
            </tr>
            <tr>
              <td>
                <a href="#platform-api">Platform API &amp; Billing</a>
              </td>
              <td>
                <code>/v1</code> gateway, budgets, and pricing rules
              </td>
            </tr>
          </tbody>
        </DocsTable>
      </>
    ),
  },
  {
    id: "why-alpha-router",
    title: "Why Alpharouter exists",
    group: "Get started",
    content: (
      <>
        <h2>Why Alpharouter exists</h2>
        <p>Teams adopting LLMs across chat, IDEs, and automation usually hit the same problems:</p>
        <ul>
          <li>Provider API keys are shared or scattered, with no central policy.</li>
          <li>Spend is hard to attribute to people, teams, or departments.</li>
          <li>Model catalogs and pricing change often.</li>
          <li>Compliance needs a durable request history.</li>
        </ul>
        <p>Alpharouter addresses this by:</p>
        <ol>
          <li>Terminating client traffic at a platform you operate.</li>
          <li>
            Syncing models and <strong>provider-native pricing</strong> from Connections (Alpharouter does not rewrite
            catalog prices).
          </li>
          <li>
            Enforcing <strong>RBAC</strong>, <strong>plans</strong>, <strong>monthly budgets</strong>, and optional
            account deactivation (read-only history; no new spend).
          </li>
          <li>
            Supporting <strong>local</strong>, <strong>LDAP/Active Directory</strong>, <strong>SAML 2.0</strong>, and{" "}
            <strong>OIDC</strong> sign-in.
          </li>
          <li>
            Offering in-app chat, media libraries, Activity, and an optional OpenAI-compatible{" "}
            <code>/v1</code> API for external tools.
          </li>
        </ol>
      </>
    ),
  },
  {
    id: "requirements",
    title: "Hardware & software requirements",
    group: "Get started",
    content: (
      <>
        <h2>Hardware &amp; software requirements</h2>
        <p>
          Alpharouter ships as a Docker Compose stack. Plan the host from two independent drivers: the always-on
          platform services (app, database, cache, object storage, Qdrant, ClamAV, Knowledge worker) and the Code
          Interpreter sandbox fleet, which is sized from its concurrent-execution ceiling rather than from the number of
          signed-in users.
        </p>

        <h3>Operating system &amp; platform</h3>
        <ul>
          <li>
            <strong>OS:</strong> a 64-bit Linux host is recommended for production (Ubuntu 22.04 LTS / 24.04 LTS,
            Debian 12, or an equivalent current kernel). macOS and Windows are supported for evaluation through Docker
            Desktop only.
          </li>
          <li>
            <strong>CPU architecture:</strong> <code>x86_64 / amd64</code> is required. The sandbox broker bundles the
            <code> x86_64</code> Docker CLI and the disposable sandbox image is built for amd64, so ARM hosts (Apple
            Silicon, Graviton) must run under amd64 emulation, which is not recommended for production.
          </li>
          <li>
            <strong>Container runtime:</strong> Docker Engine <code>24.0+</code> with the Compose v2 plugin
            (<code>docker compose</code>). The broker talks to the host Docker socket to spawn disposable containers, so
            a working Docker daemon is mandatory — rootless/podman substitutes are not validated.
          </li>
          <li>
            <strong>Networking:</strong> outbound HTTPS to your upstream LLM providers, and only the app port{" "}
            <code>8080</code> exposed to clients. Keep Postgres, Redis, SeaweedFS, Qdrant, ClamAV, and the broker on
            internal networks.
          </li>
        </ul>

        <h3>Pinned service versions</h3>
        <p>
          These are the images the repository <code>docker-compose.yml</code> pins. Keep them aligned when upgrading;
          they are validated together.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Component</th>
              <th>Version</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>PostgreSQL</td>
              <td>
                <code>16</code> (alpine)
              </td>
              <td>Primary data store; fronted by PgBouncer in transaction pooling mode</td>
            </tr>
            <tr>
              <td>PgBouncer</td>
              <td>
                <code>1.22</code>
              </td>
              <td>
                SCRAM auth; listens on <code>6432</code>
              </td>
            </tr>
            <tr>
              <td>Redis</td>
              <td>
                <code>7</code> (alpine)
              </td>
              <td>Rate limits, SSO/2FA state, Code Interpreter capacity leases, LiteLLM cache, Knowledge job streams</td>
            </tr>
            <tr>
              <td>SeaweedFS</td>
              <td>
                <code>4.40</code>
              </td>
              <td>S3-compatible object storage for media and Knowledge source bytes</td>
            </tr>
            <tr>
              <td>Qdrant</td>
              <td>
                <code>v1.19.0</code>
              </td>
              <td>Derived vector/sparse index for published Knowledge releases</td>
            </tr>
            <tr>
              <td>ClamAV</td>
              <td>
                <code>1.5.4</code>
              </td>
              <td>Malware scan for Knowledge ingest (internal; no public port)</td>
            </tr>
            <tr>
              <td>Application runtime</td>
              <td>
                Python <code>3.12</code>
              </td>
              <td>FastAPI + uvicorn; bundled headless Chromium for server-side PDF rendering</td>
            </tr>
            <tr>
              <td>Frontend build</td>
              <td>
                Node <code>20</code>
              </td>
              <td>Build-time only (the SPA is served as static files by the app)</td>
            </tr>
          </tbody>
        </DocsTable>
        <Note>
          Local development without Docker needs Python <code>3.12</code> and Node <code>20</code> on the workstation.
          You still need reachable Postgres and Redis instances for a full run.
        </Note>

        <h3>Baseline platform sizing (excluding Code Interpreter)</h3>
        <p>
          The following covers the always-on services and moderate chat/gateway traffic. Code Interpreter sandboxes are
          sized separately below.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Profile</th>
              <th>vCPU</th>
              <th>RAM</th>
              <th>Disk</th>
              <th>Use</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Evaluation / single box</td>
              <td>4</td>
              <td>8 GiB</td>
              <td>40 GiB SSD</td>
              <td>Trials and small teams; Code Interpreter kept at a low ceiling</td>
            </tr>
            <tr>
              <td>Small production</td>
              <td>8</td>
              <td>16 GiB</td>
              <td>100 GiB SSD</td>
              <td>Daily use for a department; light concurrent Code Interpreter</td>
            </tr>
            <tr>
              <td>Growing production</td>
              <td>16+</td>
              <td>32+ GiB</td>
              <td>250+ GiB SSD</td>
              <td>Higher concurrency; media growth; larger request logs</td>
            </tr>
          </tbody>
        </DocsTable>
        <Note>
          Disk grows with media and Knowledge objects (SeaweedFS), Qdrant collections, request logs, and the app{" "}
          <code>/tmp</code> tmpfs used to pack ZIP downloads (Compose reserves up to <code>10g</code>). Provision RAM
          above the tmpfs sizes so heavy exports do not compete with service memory.
        </Note>

        <h3>Sizing the Code Interpreter fleet</h3>
        <p>
          Capacity must be planned from the configured concurrent-sandbox ceiling, not from signed-in users. Each active
          execution is a disposable container. With the default per-sandbox memory limit of <code>256MiB</code>, 200
          simultaneous containers reach a theoretical sandbox ceiling of about <strong>50GiB RAM</strong> before adding
          Docker, the broker, API workers, database, Redis, object storage, tmpfs, and OS headroom. CPU demand can
          approach one vCPU per active sandbox.
        </p>
        <Warn>
          Do not advertise a 200-execution profile by only raising the concurrency ceiling. Validate 50, 100, 150, and
          200 concurrency stages with representative workspace and artifact sizes, then set the operational ceiling
          from <a href="#admin-code-interpreter">Admin → Code Interpreter</a> to the highest stage that passes
          latency, memory, cancellation, and soak-test gates. See{" "}
          <a href="#architecture">Architecture &amp; services</a> for the request path and broker trust boundary.
        </Warn>
        <Warn>
          <strong>Two ceilings guard concurrency, and the smaller one decides.</strong> The application admits turns
          through a leased semaphore in Redis, capped by <code>CODE_INTERPRETER_CAPACITY_GLOBAL_MAX</code> and
          tunable at runtime. The broker holds a semaphore of its own, fixed at deploy by{" "}
          <code>SANDBOX_MAX_CONCURRENT</code>. Nothing ties the two numbers together: raise the operational limit
          above the broker&apos;s and the extra turns are admitted by the application and then refused by the broker,
          with a different error. Set both, and keep them equal unless you mean otherwise —{" "}
          <a href="#admin-code-interpreter">Code Interpreter</a> says which one is binding.
        </Warn>
      </>
    ),
  },
  {
    id: "architecture",
    title: "Architecture & services",
    group: "Get started",
    content: (
      <>
        <h2>Architecture &amp; services</h2>
        <p>
          Alpharouter is one application container that serves the React SPA and the API. Supporting services run beside it in
          Docker Compose.
        </p>
        <AdminArchitectureDiagram />
        <h3>Surfaces</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Surface</th>
              <th>Path</th>
              <th>Auth</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>User app</td>
              <td>
                <code>/app/*</code>
              </td>
              <td>HttpOnly session cookie + CSRF on unsafe <code>/api/*</code> methods</td>
            </tr>
            <tr>
              <td>Admin panel</td>
              <td>
                <code>/admin/*</code>
              </td>
              <td>Same cookie; menus gated by RBAC</td>
            </tr>
            <tr>
              <td>OpenAI-compatible gateway</td>
              <td>
                <code>/v1/*</code>
              </td>
              <td>
                <code>Authorization: Bearer</code> — Alpharouter API key, user API key, or gateway master key
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>Runtime services</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Service</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>alpha-router</strong> (uvicorn)
              </td>
              <td>FastAPI app, SPA static files, LiteLLM proxy, schedulers, billing, Agent runtime</td>
            </tr>
            <tr>
              <td>
                <strong>PostgreSQL</strong> + <strong>PgBouncer</strong>
              </td>
              <td>
                Primary data store (users, catalog, chat rows, Agent/Knowledge records, logs, reservations). App
                connects through PgBouncer in transaction pooling mode.
              </td>
            </tr>
            <tr>
              <td>
                <strong>Redis</strong>
              </td>
              <td>
                Rate limits, SSO/2FA pending state, LiteLLM cache, Knowledge job streams (in-memory fallback if Redis is
                unavailable)
              </td>
            </tr>
            <tr>
              <td>
                <strong>SeaweedFS</strong>
              </td>
              <td>
                S3-compatible object storage for media blobs and Knowledge source bytes (authenticated access via
                Alpharouter APIs only)
              </td>
            </tr>
            <tr>
              <td>
                <strong>Qdrant</strong>
              </td>
              <td>
                Derived vector/sparse index for published Knowledge releases. Rebuild from PostgreSQL; never treat as
                source of truth.
              </td>
            </tr>
            <tr>
              <td>
                <strong>ClamAV</strong>
              </td>
              <td>Malware scan for Knowledge uploads in quarantine before parse and index</td>
            </tr>
            <tr>
              <td>
                <strong>alpha-router-knowledge-scheduler</strong> / <strong>-worker</strong>
              </td>
              <td>
                Same app image. Scheduler enqueues ingest and retention jobs; worker parses, scans, embeds, and
                publishes Qdrant aliases.
              </td>
            </tr>
            <tr>
              <td>
                <strong>sandbox-broker</strong>
              </td>
              <td>
                Internal HTTP service that spawns disposable code-interpreter containers. Listens on an internal Docker
                network; the Docker socket is a residual host trust boundary — never publish the broker port.
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <Note>
          Hardware sizing, pinned service versions, and the Code Interpreter fleet calculation live in{" "}
          <a href="#requirements">Hardware &amp; software requirements</a>.
        </Note>
        <h3>LLM request path (summary)</h3>
        <ol>
          <li>
            Client calls <code>POST /api/chat/completions</code> or <code>POST /v1/chat/completions</code>, optionally
            with an explicit Agent or auto-route.
          </li>
          <li>
            Alpharouter resolves an enabled model and Connection key. Code Interpreter requests validate their workspace
            and acquire a Redis capacity lease before Alpharouter <strong>reserves</strong> budget (or API-key credit).
          </li>
          <li>
            Streaming goes through LiteLLM to the upstream provider. Optional tools: web search/fetch and code
            interpreter (via sandbox-broker).
          </li>
          <li>
            When a specialist Agent is in play, the runtime plans the turn, retrieves from authorized published
            Knowledge releases in Qdrant, requires citations when policy says so, and fail-closes to a localized safe
            message if citation integrity fails. Turn metadata is stored on <code>agent_runs</code> without raw prompts
            or provider output.
          </li>
          <li>
            Every upstream attempt is normalized into usage events and immutable ledger entries. The reservation is{" "}
            <strong>settled</strong> from the highest-confidence available cost; in-app chat also persists messages
            server-side during the stream.
          </li>
        </ol>
        <Note>
          Image generation uses <code>POST /api/images/generate</code> with its own model selection, retries, and the
          same reservation/settle billing pattern. Video generation uses <code>POST /api/videos/generate</code>{" "}
          (async OpenRouter <code>/videos</code> jobs) plus <code>GET /api/videos/jobs/{"{id}"}</code> polling — never
          inbound webhooks — and settles with <code>service_type=video</code>.
        </Note>
      </>
    ),
  },
  {
    id: "deployment",
    title: "Deployment overview",
    group: "Get started",
    content: (
      <>
        <h2>Deployment overview</h2>
        <p>
          Production deployments typically use the repository <code>docker-compose.yml</code>: Postgres, PgBouncer,
          Redis, SeaweedFS, Qdrant, ClamAV, sandbox-broker, a one-shot <code>db-init</code> Alembic migrate, Knowledge
          scheduler/worker, and the <code>alpha-router</code> app service (port <code>8080</code>).{" "}
          <code>docker compose up --build -d</code> prepares the disposable sandbox image through a one-shot
          initializer; its <code>Exited (0)</code> status is expected. The long-running{" "}
          <code>alpha-router-sandbox-broker</code> smoke-tests the image at startup and creates a short-lived container
          for each execution, so operators must not start a persistent sandbox manually.
        </p>
        <h3>Configuration</h3>
        <p>
          All settings load from environment / <code>.env</code> (see <code>.env.example</code>). Important groups:
        </p>
        <ul>
          <li>
            <strong>Environment gate</strong> — <code>ENVIRONMENT=production</code> enables the startup production
            guard; <code>PRODUCTION_GUARD_MODE</code> is <code>hard-fail</code> (default) or <code>warning</code>.
          </li>
          <li>
            <strong>Secrets</strong> — <code>SECRET_KEY</code>, <code>DATA_ENCRYPTION_KEY</code>, database/Redis/S3
            credentials, <code>QDRANT_API_KEY</code>, <code>SANDBOX_BROKER_TOKEN</code> (≥32 characters),{" "}
            <code>GATEWAY_MASTER_KEY</code>.
          </li>
          <li>
            <strong>URLs</strong> — <code>FRONTEND_URL</code>, <code>API_PUBLIC_URL</code> (used for SAML/OIDC
            callbacks and CORS/CSRF origin checks).
          </li>
          <li>
            <strong>Object storage</strong> — <code>S3_*</code> pointing at SeaweedFS (or another S3-compatible
            endpoint).
          </li>
        </ul>
        <Warn>
          Never commit real <code>.env</code> values. The production guard refuses to boot when known insecure defaults
          remain (placeholder secrets, missing broker token, unauthenticated Redis, cleartext public URLs, legacy Bearer
          auth, and related checks). Loopback and Compose-internal hostnames are deliberately allowed for single-box
          installs.
        </Warn>
        <h3>Health</h3>
        <p>
          <code>GET /health</code> returns a minimal liveness payload. Dependency readiness is owned by your
          orchestration layer (Compose healthchecks), not by expanding this endpoint into a data probe.
        </p>
        <h3>Schema &amp; migrations</h3>
        <p>
          On startup Alpharouter creates ORM tables under a PostgreSQL advisory lock, applies nullable column patches for new
          fields, and creates any missing current-schema indexes. Greenfield deployments do not run historical data or storage
          migrations. There is no separate Alembic revision history for operators to apply by hand.
        </p>
      </>
    ),
  },
  {
    id: "quickstart",
    title: "First-time setup",
    group: "Get started",
    content: (
      <>
        <h2>First-time setup</h2>
        <ol>
          <li>
            Deploy Compose (or your equivalent) with a filled <code>.env</code>. Confirm <code>/health</code> and that
            you can open the UI.
          </li>
          <li>
            Sign in with the bootstrap local admin (<code>ADMIN_USERNAME</code> / <code>ADMIN_PASSWORD</code>). Change
            that password immediately after first login.
          </li>
          <li>
            Open <strong>Connections</strong> → create a provider connection → <strong>Sync now</strong>.
          </li>
          <li>
            Open <strong>Models</strong> and enable only the models you want employees to use.
          </li>
          <li>
            Create a <strong>Plan</strong> with a monthly USD budget and assign it to users, groups, or departments.
          </li>
          <li>
            Configure <strong>Authentication</strong> (LDAP / SAML / OIDC) if you are not staying on local accounts
            only.
          </li>
          <li>
            Optionally create <strong>API Keys</strong> for external OpenAI-compatible clients, and configure{" "}
            <strong>SMTP</strong> if you will email reports.
          </li>
          <li>
            Review <strong>Storage Management</strong> and <strong>Retention Policy</strong> before production traffic
            grows.
          </li>
        </ol>
        <Note>
          Users without an assigned (or inherited) budget plan receive HTTP 402 when they try to spend. Assign plans
          before inviting people to chat.
        </Note>
      </>
    ),
  },
  // ── Security ──────────────────────────────────────────────────────────────
  {
    id: "security-overview",
    title: "Security overview",
    group: "Security",
    content: (
      <>
        <h2>Security overview</h2>
        <p>
          Alpharouter hardens the browser surface with cookie sessions and CSRF, encrypts secrets at rest, gates admin menus
          with RBAC, and isolates code execution in disposable containers. Upstream provider keys never leave the
          Connections table as plaintext in the API responses.
        </p>
        <ul>
          <li>
            <a href="#sign-in">Sign-in &amp; identity</a>
          </li>
          <li>
            <a href="#sessions-csrf">Sessions, cookies &amp; CSRF</a>
          </li>
          <li>
            <a href="#rbac-model">RBAC model</a>
          </li>
          <li>
            <a href="#secrets-encryption">Secrets &amp; encryption</a>
          </li>
          <li>
            <a href="#hardening">Production hardening checklist</a>
          </li>
          <li>
            <a href="#admin-storage-management">Upload file types</a> — which extensions users may upload, and the
            checks (bytes-must-match-name, download-only delivery, ClamAV) that hold regardless of the list.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "sign-in",
    title: "Sign-in & identity",
    group: "Security",
    content: (
      <>
        <h2>Sign-in &amp; identity</h2>
        <p>
          Configure providers under <strong>Authentication</strong> (<code>/admin/authentication</code>). Env vars are
          only a fallback; database rows written from the admin UI take precedence.
        </p>
        <h3>Local</h3>
        <p>
          Username/password with bcrypt. Optional TOTP 2FA for local accounts (user Settings → Security). Super Admins
          can disable another user’s 2FA from the Users edit modal when needed.
        </p>
        <h3>Password policy</h3>
        <p>
          Every password set in Alpharouter meets the same rules, wherever it is set: an administrator creating a
          user or resetting a password, a person changing theirs in Settings, creating an account by email, or
          resetting a forgotten password by email. A password must:
        </p>
        <ul>
          <li>
            be at least 8 characters long (<code>PASSWORD_MIN_LENGTH</code> can raise this, never lower it);
          </li>
          <li>include an uppercase letter, a lowercase letter, a digit and a symbol;</li>
          <li>not contain the username, or the part of the email address before the @;</li>
          <li>not be one of the most common passwords.</li>
        </ul>
        <p>
          The forms tick off each rule as it is met; the server checks again and refuses a password that does not
          meet them. Passwords saved before the policy are not touched and keep working: the rules apply the next time
          the password is set. Directory (LDAP) and single sign-on passwords are governed where they are kept.
        </p>
        <h3>Email sign-up and password reset</h3>
        <p>
          When turned on under <a href="#admin-authentication">Authentication → Email sign-up</a>, people can create
          their own local account from the sign-in page with a code sent to their email address, and people with a
          local account can reset a forgotten password the same way. Both need the{" "}
          <a href="#admin-smtp">SMTP Server</a>.
        </p>
        <h3>LDAP / Active Directory</h3>
        <p>
          LDAPS bind with a service account, Sync OUs, optional prune of users/groups outside those OUs, and a daily
          sync schedule. Use <strong>Test</strong> before enabling for production, then <strong>Sync AD</strong>.
        </p>
        <h3>SAML 2.0</h3>
        <p>
          IdP metadata via public URL (SSRF-guarded) or uploaded XML (preferred for internal IdPs; XML wins when both
          are set), SP entity ID, ACS URL (shown read-only), attribute mapping, and signature options. Login uses a
          one-time exchange code (Redis, short TTL) so JWTs are never placed in redirect URLs.
        </p>
        <h3>OIDC</h3>
        <p>
          Issuer, client ID/secret, scopes, claim mapping, PKCE authorize/callback flow, and the same one-time exchange
          pattern as SAML.
        </p>
        <h3>Logout &amp; revocation</h3>
        <p>
          Logout increments the user’s <code>token_version</code>. Previously issued JWTs with a lower{" "}
          <code>ver</code> claim are rejected. Password reset and related admin actions also bump the version where
          applicable.
        </p>
      </>
    ),
  },
  {
    id: "sessions-csrf",
    title: "Sessions, cookies & CSRF",
    group: "Security",
    content: (
      <>
        <h2>Sessions, cookies &amp; CSRF</h2>
        <DocsTable>
          <thead>
            <tr>
              <th>Cookie</th>
              <th>Properties</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>alpha_router_session</code>
              </td>
              <td>HttpOnly, <code>path=/api</code>, SameSite=Lax — carries the JWT</td>
            </tr>
            <tr>
              <td>
                <code>alpha_router_csrf</code>
              </td>
              <td>
                Readable, <code>path=/</code> — double-submit token; SPA sends <code>X-CSRF-Token</code> on unsafe
                methods
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          CSRF is enforced for unsafe methods under <code>/api/</code> when a session cookie is present. Login, 2FA, and
          SSO exchange paths keep Origin checks with defined exemptions; SAML ACS is fully exempt (IdP form POST). The{" "}
          <code>/v1</code> gateway is outside CSRF (API-key auth only).
        </p>
        <p>
          An SSO sign-in is tied to the browser that started it: <code>/saml/login</code> and <code>/oidc/login</code>{" "}
          give it a short-lived httpOnly cookie, and the one-time code in <code>/login?code=…</code> is only redeemed by a
          browser carrying the same cookie. A sign-in link copied to another browser fails with "Invalid or expired login
          code" and shows in Sign-in Activity as <code>sso_code_other_browser</code>.
        </p>
        <p>
          Allowed Origins include <code>FRONTEND_URL</code>, loopback <code>:8080</code>, and HTTP Origins on RFC1918
          addresses (single-box LAN). <code>Secure</code> cookies are set in production, with a carve-out for same-origin
          HTTP on private LAN installs.
        </p>
        <Warn>
          Legacy browser Bearer JWT auth (<code>ALLOW_LEGACY_BEARER_AUTH</code>) is off by default. Enabling it bypasses
          the CSRF cookie path for API calls that send only <code>Authorization</code> — keep it disabled in production.
        </Warn>
        <h3>Inactive users</h3>
        <p>
          Disabled accounts can still authenticate for read-only access to their own chat history and media, but cannot
          send new messages or create spend. Soft-deleted accounts (<code>deleted_at</code> set) cannot authenticate.
        </p>
      </>
    ),
  },
  {
    id: "rbac-model",
    title: "RBAC model",
    group: "Security",
    content: (
      <>
        <h2>RBAC model</h2>
        <p>
          Permissions are role slugs assigned per user (many roles supported). Admin menus are defined in eight
          categories matching the sidebar. Write access is least-privilege: if any of a user’s roles for a menu is
          read-only, writes are denied.
        </p>
        <h3>Primary assignable roles</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Role</th>
              <th>Access</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>User</strong>
              </td>
              <td>
                <code>/app</code> only (chat, media, activity, manual)
              </td>
            </tr>
            <tr>
              <td>
                <strong>Super Admin</strong>
              </td>
              <td>Full admin panel and destructive operations</td>
            </tr>
            <tr>
              <td>
                <strong>Read Only Super Admin</strong>
              </td>
              <td>Every admin menu, no writes anywhere</td>
            </tr>
            <tr>
              <td>
                <strong>API Key Admin</strong>
              </td>
              <td>API Keys menu (full admin for that menu)</td>
            </tr>
            <tr>
              <td>
                <strong>Dashboard (read-only)</strong> / <strong>Reports Admin</strong>
              </td>
              <td>Scoped access re-enabled for those menus</td>
            </tr>
            <tr>
              <td>
                <strong>Support</strong>
              </td>
              <td>
                Tickets menu: sees, answers, assigns and closes support tickets; no settings, no deletes (see{" "}
                <a href="#admin-tickets">Tickets</a>)
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          Most other historical per-menu roles were removed from the assignable catalog; Super Admin covers those
          menus. Assign roles from <strong>Roles</strong> (bulk assign) or inline on the <strong>Users</strong> table.
        </p>
        <h3>Read Only Super Admin</h3>
        <p>
          Sees exactly what Super Admin sees — every menu, every log, the security settings, the whole audit trail —
          and can change none of it. Intended for an auditor, a reviewer, or anyone who needs the whole picture without
          the ability to alter it.
        </p>
        <ul>
          <li>
            The lock is enforced on the server, not only in the interface: every endpoint that changes something is
            gated on a write permission this role does not hold, so it is not bypassable by calling the API directly.
          </li>
          <li>
            It is <strong>not</strong> Super Admin. Destructive and rotation operations that require Super Admin
            specifically — clearing all media, clearing all request logs, TLS certificate and IP allowlist changes,
            disabling another administrator&apos;s 2FA — are denied. It also does not bypass Agent maker/checker
            approvals, does not break glass past resource ACLs, and does not count toward the &ldquo;last
            administrator&rdquo; floor, so it can never be the reason a real Super Admin cannot be removed.
          </li>
          <li>
            It does not receive Super Admin&apos;s unrestricted model access. In chat it is subject to the same model
            visibility and plan rules as anyone else — that is spending, not reading.
          </li>
          <li>
            Granting or revoking it requires Super Admin, like Super Admin itself: it hands over sight of every menu,
            which is a platform-wide decision.
          </li>
          <li>
            Held alongside Super Admin on the same account it wins, because write access requires <em>every</em> role
            covering a menu to allow it. Assigning both makes the account read-only, not full.
          </li>
        </ul>
        <Warn>
          The bootstrap administrator account (<code>ADMIN_USERNAME</code>) cannot be made read-only. Startup restores
          Super Admin to that account if it lacks it, which is the lock-out floor — give the role to a different
          account instead.
        </Warn>
        <Note>
          End-user menus (chat, media, user manual) are always writable for active accounts — they are not gated by
          admin RBAC write locks. A Read Only Super Admin can still use Chat and their own Media; read-only describes
          what they may change in administration, not whether they may use the product.
        </Note>
      </>
    ),
  },
  {
    id: "secrets-encryption",
    title: "Secrets & encryption",
    group: "Security",
    content: (
      <>
        <h2>Secrets &amp; encryption</h2>
        <p>
          Provider API keys, SMTP passwords, LDAP/OIDC client secrets, and TOTP secrets are stored with Fernet
          encryption. The only encryption key is derived from <code>DATA_ENCRYPTION_KEY</code> (PBKDF2).
          Plaintext, malformed ciphertext, and ciphertext from another key are rejected instead of being forwarded upstream.
        </p>
        <p>
          A secret typed into a form is encrypted as typed. Where a provider API key, the SMTP password, the LDAP bind
          password or the OIDC client secret goes, a value that is itself one of this deployment&apos;s encrypted tokens
          (copied from a database backup or an export) is refused with a message saying so: saved unchanged, it would
          later be decrypted into the secret it holds and sent to whatever server the form names.
        </p>
        <h3>Sandbox trust boundary</h3>
        <p>
          Code interpreter workloads are sent to <code>alpha-router-sandbox-broker</code>, which authenticates with a
          long Bearer token (<code>SANDBOX_BROKER_TOKEN</code> / <code>CODE_SANDBOX_BROKER_TOKEN</code>, ≥32 characters)
          and starts disposable containers from <code>alpha-router-sandbox:latest</code> with{" "}
          <code>--network none</code>, read-only root, dropped capabilities, and resource limits. The broker’s Docker
          socket mount remains the residual host trust boundary — keep the broker on an internal network only and never
          publish port <code>8081</code>. Spreadsheet uploads are converted to CSV text before they reach the sandbox.
          PowerPoint (<code>.pptx</code>) attachments uploaded with Code Interpreter enabled are copied into the
          workspace as original bytes (up to 5&nbsp;MiB per file) plus an optional <code>*.slides.txt</code> summary when
          text was extracted; the sandbox image ships <code>python-pptx</code> for building or editing decks. Generated
          PDF/PPTX/CSV/JSON/text artifacts are bounded and validated twice, then stored in the requesting
          user&apos;s Media library; no host volume is mounted into the sandbox. Each execution has a Job ID and an
          explicit cancel path, so Stop terminates the disposable container and releases its capacity slot.
        </p>
        <p>
          Workspace and artifact names may use any script (Persian, Arabic, Cyrillic, CJK), so a generated file such as{" "}
          <code>گزارش-مدیریتی.pdf</code> is stored and downloadable under its own name. The name policy rejects only
          deceptive or non-local components: path separators, <code>.</code>/<code>..</code>, control characters, BiDi
          and zero-width formatting characters that hide the real extension, a leading dot or dash, and names over 128
          characters or 255 UTF-8 bytes. The extension allowlist plus per-artifact content validation remain the
          controls that decide what may leave the sandbox.
        </p>
      </>
    ),
  },
  {
    id: "hardening",
    title: "Production hardening",
    group: "Security",
    content: (
      <>
        <h2>Production hardening checklist</h2>
        <ul>
          <li>
            Set <code>ENVIRONMENT=production</code> and keep <code>PRODUCTION_GUARD_MODE=hard-fail</code> until every
            flagged item is fixed.
          </li>
          <li>
            Replace all placeholder secrets; set a dedicated <code>DATA_ENCRYPTION_KEY</code>.
          </li>
          <li>
            Require Redis authentication; wire <code>REDIS_PASSWORD</code> (or an authenticated URL).
          </li>
          <li>
            Set <code>CODE_SANDBOX_BROKER_URL</code>, a ≥32-character <code>SANDBOX_BROKER_TOKEN</code>, and (for local
            API runs) matching <code>CODE_SANDBOX_BROKER_TOKEN</code>. Verify the sandbox initializer exits with code
            zero, the broker becomes healthy, and keep <code>ALLOW_INSECURE_CODE_SUBPROCESS=false</code>.
          </li>
          <li>
            Lock OpenAPI docs to Super Admin (<code>OPENAPI_ADMIN_ONLY=true</code>).
          </li>
          <li>
            Use HTTPS for public <code>FRONTEND_URL</code> / <code>API_PUBLIC_URL</code>; enable HSTS when the public
            surface is TLS-terminated. Prefer <strong>Security → Security Settings</strong> for in-product certificates,
            then bind HTTP to loopback with <code>ALPHAROUTER_HTTP_BIND=127.0.0.1</code>.
          </li>
          <li>
            Keep all dangerous opt-in flags <code>false</code> (see table below). Startup logs a warning if any are
            enabled.
          </li>
          <li>
            Rotate the gateway master key away from any default; treat it as a full-power service credential.
          </li>
          <li>Never publish sandbox-broker ports to the host or public network.</li>
        </ul>
        <h3>Dangerous opt-in flags</h3>
        <p>
          These escape hatches default to <code>false</code>. Do not enable them on shared or internet-facing hosts.
          Prefer the safer alternative in the last column.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Flag</th>
              <th>If enabled</th>
              <th>When (if ever)</th>
              <th>Safer alternative</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>ALLOW_LEGACY_BEARER_AUTH</code>
              </td>
              <td>Browser JWT in <code>Authorization</code> bypasses cookie + CSRF</td>
              <td>Never in production; rejected by production guard</td>
              <td>Session cookies for browsers; <code>/v1</code> API keys for machines</td>
            </tr>
            <tr>
              <td>
                <code>ALLOW_SSRF_PRIVATE_RANGES</code>
              </td>
              <td>
                <code>ssrf_guard</code> allows private/loopback/metadata fetches
              </td>
              <td>Isolated internal lab only, with a written exception</td>
              <td>Upload SAML Metadata XML; expose internal docs via a controlled proxy</td>
            </tr>
            <tr>
              <td>
                <code>ALLOW_INSECURE_CODE_SUBPROCESS</code>
              </td>
              <td>Code interpreter can run on the API host (development only)</td>
              <td>Local single-developer lab without Docker broker; never production</td>
              <td>
                Keep <code>CODE_SANDBOX_BROKER_URL</code> + <code>SANDBOX_BROKER_TOKEN</code>
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <Warn>
          Copying <code>true</code> for these flags from an old lab <code>.env</code> into a shared server is a common
          misconfiguration. Leave them <code>false</code> unless you deliberately accept the risk.
        </Warn>
        <p>
          Browser hardening: CSP starts in Report-Only mode; enforced CSP is opt-in via{" "}
          <code>CONTENT_SECURITY_POLICY</code>. Review reports before enforcing.
        </p>
      </>
    ),
  },
  {
    id: "security-settings-https",
    title: "HTTPS certificates",
    group: "Security",
    content: (
      <>
        <h2>HTTPS certificates</h2>
        <p>
          <strong>Security → Security Settings</strong> stores a certificate and private key, then writes desired TLS
          state onto a shared volume. The <code>alpha-router-edge</code> container (nginx, host network) watches that
          volume, runs <code>nginx -t</code>, and reloads without restarting the application.
        </p>
        <ul>
          <li>Upload PEM (certificate + key, optional chain) or PKCS#12. Private keys are encrypted at rest and never returned by the API.</li>
          <li>Activate on port 443 or any free port that is not reserved by Alpharouter services.</li>
          <li>
            On activate (and when Storage transfer limits change), the edge nginx config uses a{" "}
            <code>client_max_body_size</code> derived from Storage max upload / chat total so large chat attachments
            are not rejected at the TLS edge before they reach the app.
          </li>
          <li>Keep HTTP on 8080 during cutover, confirm <code>https://host:port/health</code>, then set <code>ALPHAROUTER_HTTP_BIND=127.0.0.1</code>.</li>
          <li>
            Once the edge serves HTTPS, a request that reaches port 8080 without passing through it is redirected to
            HTTPS (<code>HTTP_DIRECT_ACCESS=redirect</code>); <code>/health</code>, <code>/ready</code>,{" "}
            <code>/metrics</code>, loopback and <code>TRUSTED_PROXY_CIDRS</code> are exempt. The edge proves itself
            with a secret it shares with the app, so a client that reaches 8080 directly cannot forge{" "}
            <code>X-Forwarded-For</code> (<code>TRUST_LOCAL_GATEWAY_PROXY=auto</code>). Set it to <code>true</code>{" "}
            only for a reverse proxy of your own on the same host.
          </li>
          <li>Revert to HTTP from the same page if the listener does not come up.</li>
          <li>
            The page shows an expiry warning when the active certificate is near the end of its validity (and an error
            banner after expiry). Replace the cert before clients start failing TLS.
          </li>
        </ul>
        <Warn>
          If HTTP stays published on <code>0.0.0.0:8080</code> after HTTPS is on, clients can skip the edge proxy. Bind
          loopback after you confirm TLS.
        </Warn>
      </>
    ),
  },
  {
    id: "security-settings-ip",
    title: "Admin IP restrictions",
    group: "Security",
    content: (
      <>
        <h2>Admin IP restrictions</h2>
        <p>
          The allowlist applies to <code>/admin</code> and <code>/api/admin/*</code> only. Login and end-user routes
          stay reachable so operators can recover.
        </p>
        <ul>
          <li>
            <strong>off</strong> — no restriction.
          </li>
          <li>
            <strong>monitor</strong> — log and increment <code>admin_ip_denied</code> without blocking.
          </li>
          <li>
            <strong>enforce</strong> — deny unmatched clients. The API refuses to enable this unless the current browser
            IP is already listed.
          </li>
        </ul>
        <p>
          Break-glass inside the app container:{" "}
          <code>python -m app.security_breakglass --disable-admin-ip-restriction</code>. The env kill-switch is{" "}
          <code>ADMIN_IP_RESTRICTION_DISABLED=true</code>.
        </p>
        <Note>
          <code>X-Forwarded-For</code> is trusted only from <code>TRUSTED_PROXY_CIDRS</code> (default loopback, which is
          the host-network edge).
        </Note>
      </>
    ),
  },

  {
    id: "security-guardrails",
    title: "Guardrails",
    group: "Security",
    content: (
      <>
        <h2>Guardrails</h2>
        <p>
          Path: <code>/admin/guardrails</code> (<strong>Security → Guardrails</strong>). Guardrails stop the
          organisation&apos;s data from leaving through AI models: card numbers, national codes, keys, internal host
          names, project code names — whatever an administrator describes. Everything here is the
          administrator&apos;s:
        </p>
        <ul>
          <li>
            <strong>Nothing is on until you turn it on.</strong> A fresh install has no rules; the library patterns
            detect nothing until a rule uses them.
          </li>
          <li>
            <strong>Users cannot override a rule.</strong> There is no &ldquo;send anyway&rdquo;. Super Admins,
            Private mode chats and Gateway API keys are checked like everyone else; an exception exists only where a
            rule&apos;s <em>Who</em> list says so.
          </li>
          <li>
            <strong>Values are never stored.</strong> Events keep which rule matched, how many times and a short hint
            (<code>6037…3453</code>), not the text.
          </li>
        </ul>

        <h3>Patterns — what to detect</h3>
        <p>
          The <strong>Patterns</strong> tab lists 14 library patterns (bank card with a Luhn check, IBAN/Sheba,
          Iranian national code and mobile number, email, IPv4, OpenAI/Anthropic, AWS, GitHub and Google keys, private
          keys, JWTs, a written-out password, database connection strings) and your own. A pattern is one of:
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Kind</th>
              <th>Matches</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Regular expression</td>
              <td>
                RE2 syntax (as in Go and Google products): no back-references or look-arounds, and a match always takes
                time in proportion to the text, so no expression can hang the server. Up to 1000 characters.
              </td>
            </tr>
            <tr>
              <td>Word list</td>
              <td>Whole words or phrases, one per line (up to 500), such as project code names.</td>
            </tr>
            <tr>
              <td>Domain list</td>
              <td>A host and every subdomain of it (<code>intranet.example</code> also matches <code>wiki.intranet.example</code>).</td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          Options: case sensitivity; <em>normalise</em> (Persian and Arabic digits and letters are read as one, and
          zero-width characters are ignored, so a card number typed in Persian digits is still a card); <em>context
          words</em> that must appear within a distance; a <em>validator</em> (Luhn, IBAN, national code);{" "}
          <em>never match</em> values (known test numbers); and the <em>mask label</em> (<code>CARD</code> gives{" "}
          <code>[CARD_1]</code>). Each pattern holds samples it must and must not match; the form tries them, and
          any text you paste, as you type, and refuses to save an expression RE2 rejects or a sample that fails.
          Patterns move between installations with <strong>Export</strong> / <strong>Import</strong>.
        </p>

        <h3>Rules — what to do</h3>
        <p>
          A rule joins patterns (<em>any</em> or <em>all</em> of them, at least <em>n</em> matches) to the channels it
          watches, the destinations it cares about, an action and who it applies to.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Channel</th>
              <th>What is checked</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Chat messages</td>
              <td>
                What a person types in the web chat and the conversation so far; also chat titles, prompts sent
                for improving, and image, video and speech prompts.
              </td>
            </tr>
            <tr>
              <td>Attached files</td>
              <td>The text extracted from files attached to a chat message.</td>
            </tr>
            <tr>
              <td>Context</td>
              <td>
                What the platform adds: memory, project files, knowledge, the chat&apos;s summary, an Agent&apos;s
                prompt; also what is sent to make a summary or extract memories (sent masked, values put back).
              </td>
            </tr>
            <tr>
              <td>Browser extension</td>
              <td>Turns sent from the extension, including pages shared from the browser, and the agent&apos;s review model.</td>
            </tr>
            <tr>
              <td>Gateway</td>
              <td>Requests to <code>/v1</code> with an API key, embeddings included.</td>
            </tr>
            <tr>
              <td>Web search</td>
              <td>The queries the model sends to a search service.</td>
            </tr>
            <tr>
              <td>Web fetch</td>
              <td>The addresses the model asks to read, and every address a page redirects to.</td>
            </tr>
          </tbody>
        </DocsTable>
        <DocsTable>
          <thead>
            <tr>
              <th>Action</th>
              <th>Effect</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Block</td>
              <td>Nothing is sent; the person sees the rule&apos;s message. A search service is skipped for the next one.</td>
            </tr>
            <tr>
              <td>Redact</td>
              <td>
                Each value is replaced with a placeholder before it leaves. With <em>Give values back</em> on (the
                default) the reply shows the real values again; the model never saw them. Not for Web fetch.
              </td>
            </tr>
            <tr>
              <td>Route</td>
              <td>
                The turn goes to the model you name — normally one on an <em>Internal</em> connection — instead of the
                one chosen. Chat, attached files, extension and Gateway only. An Agent&apos;s turn, and a match found
                in the context, are blocked instead (their model cannot change mid-turn).
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          What the person sees: a block shows the rule&apos;s message in place of the answer, as the
          organisation&apos;s, never as a model&apos;s error. The blocked message is kept in the chat with the found
          values replaced by hints, is never sent to a model again, and its words go back to the message box. Redact
          and route put a note above the answer. When values were masked, the model is told that the placeholders
          stand for real values, so it does not comment on them. The rule form warns when a message speaks of
          another action than the rule takes (&ldquo;blocked&rdquo; on a rule that masks).
        </p>
        <p>
          When several rules match, block wins over route, and route over redact. Each rule has a mode:{" "}
          <strong>Off</strong>, <strong>Monitor</strong> (records what it would have done, changes nothing — use it to
          tune a rule on real traffic) and <strong>Enforce</strong>. New rules start in Monitor. The <em>Who</em>{" "}
          editor uses the same Public/Private and allow/deny lists as models: deny wins, so a rule can apply to
          everyone except a named group. A key whose owner was deactivated is still checked. The <code>{"{model}"}</code> placeholder in a message names the model a
          routed turn went to.
        </p>

        <h3>Destinations</h3>
        <p>
          Every model connection and search service has a trust level: <strong>Internal</strong> (on your own
          servers), <strong>Trusted external</strong> (a provider under contract) or <strong>Public</strong> (the
          default). A rule limited to <em>Public</em> lets the same text go to an internal model. Set the levels on the{" "}
          <strong>Destinations</strong> tab.
        </p>

        <h3>Test a text, events and the overview</h3>
        <ul>
          <li>
            <strong>Test a text</strong> runs the rules in force against a text, channel and destination you choose,
            and shows the decision and the masked text. Nothing is sent or recorded.
          </li>
          <li>
            <strong>Events</strong> lists every block, redact, route, monitor match and engine error, filterable and
            exportable as CSV. <strong>Overview</strong> sums the last seven days.
          </li>
        </ul>

        <h3>Settings</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>Default</th>
              <th>Meaning</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>When a text cannot be checked</td>
              <td>Stop it (fail closed)</td>
              <td>If the engine fails, the request is refused; or let it through and record an engine error.</td>
            </tr>
            <tr>
              <td>Give masked values back in replies</td>
              <td>On</td>
              <td>Off keeps the placeholders in what the person reads.</td>
            </tr>
            <tr>
              <td>Keep events for</td>
              <td>180 days</td>
              <td>Older events are deleted every night at 04:45.</td>
            </tr>
            <tr>
              <td>Alert emails</td>
              <td>None</td>
              <td>Told when a rule blocks something; at most one email per rule every 10 minutes (needs SMTP).</td>
            </tr>
          </tbody>
        </DocsTable>

        <h3>Access</h3>
        <p>
          The <code>guardrails</code> menu (Security category) grants the page. A read-only role sees rules, patterns
          and events but cannot change them or use <em>Test a text</em> and the pattern tester. Every change is in
          Admin Logs and takes effect on the next request, on every worker.
        </p>

        <Warn>
          <p>Limits to know:</p>
          <ul>
            <li>Replies are not scanned; only what is sent to a model, search service or address is.</li>
            <li>Text in images and scanned PDFs (OCR) and names found by meaning (NER) are not detected.</li>
            <li>An Agent&apos;s knowledge search embeds the question before the turn is checked.</li>
            <li>
              Tool-call arguments in Gateway requests are not read; masked values reach tools as placeholders.
            </li>
            <li>An image prompt is checked for the model chosen, not again for a fallback model.</li>
            <li>
              Paths that are not chat turns (titles, summaries, embeddings, media) never route: a route rule blocks
              them.
            </li>
            <li>Exceptions do not expire, and there is no second approver for rule changes.</li>
            <li>A rule&apos;s history is in Admin Logs, not on the rule.</li>
          </ul>
        </Warn>
      </>
    ),
  },

  // ── Overview ──────────────────────────────────────────────────────────────
  {
    id: "admin-menu",
    title: "Admin menu map",
    group: "Overview",
    content: (
      <>
        <h2>Admin menu map</h2>
        <p>
          The admin sidebar groups match RBAC categories. Items you cannot access are hidden. A read-only role can open
          menus but cannot save destructive changes (writes show as locked).
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Group</th>
              <th>Menus</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>User panel</td>
              <td>Shortcuts into <code>/app</code> (Chat, Media, Activity, User Manual)</td>
            </tr>
            <tr>
              <td>Overview</td>
              <td>Dashboard, Operations, Database, Tickets</td>
            </tr>
            <tr>
              <td>Agents &amp; Knowledge</td>
              <td>Overview, Agent Studio, Knowledge Bases, Tool Registry, Evaluations, Approvals, Audit</td>
            </tr>
            <tr>
              <td>Models &amp; API</td>
              <td>Connections, Models, API Keys</td>
            </tr>
            <tr>
              <td>Chat experience</td>
              <td>
                Chat Tools, Code Interpreter, Browser Extension, <strong>Desktop App</strong>, Feature Access, Memory
              </td>
            </tr>
            <tr>
              <td>People &amp; access</td>
              <td>Roles, Users, Deleted Users, Groups, Plans, Authentication</td>
            </tr>
            <tr>
              <td>Security</td>
              <td>Security Settings (HTTPS certificates and admin IP allowlist), Guardrails</td>
            </tr>
            <tr>
              <td>Integrations</td>
              <td>SMTP Server, Exchange EWS</td>
            </tr>
            <tr>
              <td>Data &amp; reports</td>
              <td>Storage Management, Retention Policy, Reports, Projects, API Logs, Admin Logs, Sign-in Activity</td>
            </tr>
            <tr>
              <td>Developer</td>
              <td>Admin Guide, User Manual</td>
            </tr>
          </tbody>
        </DocsTable>
      </>
    ),
  },
  {
    id: "admin-dashboard",
    title: "Dashboard",
    group: "Overview",
    content: (
      <>
        <h2>Dashboard</h2>
        <p>
          Path: <code>/admin</code>. Service-wide <strong>Activity</strong> for administrators — spend, requests,
          tokens, heatmaps, trends, and exploration tools. The same tabbed Activity UI is reused wherever usage is scoped
          (see <a href="#admin-activity-scopes">Activity scopes</a>).
        </p>
        <ul>
          <li>
            <strong>Toolbar</strong> — period, group-by (model / app / user), timezone, filters (model, user, app,
            status, API key), CSV/PDF export.
          </li>
          <li>
            <strong>Overview</strong> — KPIs with sparklines, top users/apps, usage and token charts, request heatmap.
          </li>
          <li>
            <strong>Trends</strong> — models, users, API keys, and apps over time.
          </li>
          <li>
            <strong>Explore</strong> — custom metric, grouping, rollup, ranking, chart type, and table; PDF download.
          </li>
        </ul>
        <Note>
          Personal usage for any signed-in user (including admins) is under <strong>Activity</strong> in the user panel
          (<code>/app/my-activity</code> or <code>/admin/my-activity</code>). That view hides organization-wide
          dimensions such as “top users” and cannot filter by user.
        </Note>
      </>
    ),
  },
  {
    id: "admin-activity-scopes",
    title: "Activity scopes",
    group: "Overview",
    content: (
      <>
        <h2>Activity scopes</h2>
        <p>
          Alpharouter uses one shared Activity experience (Overview · Trends · Explore) everywhere usage is analyzed.
          Each scope fixes the dataset and hides filters that would be meaningless (for example an API-key page does not
          offer an “API key” filter).
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Scope</th>
              <th>Path</th>
              <th>What it shows</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Service (Dashboard)</td>
              <td>
                <code>/admin</code>
              </td>
              <td>All organization traffic; full filters and Group-by</td>
            </tr>
            <tr>
              <td>My Activity</td>
              <td>
                <code>/admin/my-activity</code>
              </td>
              <td>Signed-in user only; no user filter or user trends</td>
            </tr>
            <tr>
              <td>User</td>
              <td>
                <code>/admin/users/&lt;id&gt;/activity</code>
              </td>
              <td>One user; no user filter</td>
            </tr>
            <tr>
              <td>Gateway API key</td>
              <td>
                <code>/admin/api-keys/&lt;id&gt;/activity</code>
              </td>
              <td>One gateway key; no API-key filter or API-key trends</td>
            </tr>
            <tr>
              <td>Connection</td>
              <td>
                <code>/admin/connections/&lt;id&gt;/activity</code>
              </td>
              <td>Models on that connection; Explore hides provider grouping</td>
            </tr>
            <tr>
              <td>Group</td>
              <td>
                <code>/admin/groups/&lt;id&gt;/activity</code>
              </td>
              <td>Members of the group; standard user/model/app filters</td>
            </tr>
            <tr>
              <td>Project</td>
              <td>
                <code>/app/projects/&lt;id&gt;/activity</code>
              </td>
              <td>
                One project&apos;s spend (Primary Owner, Owner, or Reports admin). Admin list:{" "}
                <code>/admin/project-usage</code>
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          Gateway API key and User rows also link to scoped <strong>Logs</strong> (
          <code>/admin/api-keys/&lt;id&gt;/logs</code>) — the same API Logs table with the key pre-selected. User-scoped
          logs use query parameters on <code>/admin/logs</code>.
        </p>
        <Note>
          <strong>Agent Audit</strong> (<code>/admin/agent-activity</code>) is separate: runtime guardrail and retrieval
          metadata, not billing analytics.
        </Note>
      </>
    ),
  },
  {
    id: "admin-operations",
    title: "Operations",
    group: "Overview",
    content: (
      <>
        <h2>Operations</h2>
        <p>
          Path: <code>/admin/operations</code> (alias <code>/admin/debug</code>). Infrastructure and API health — not
          billing analytics.
        </p>
        <ul>
          <li>
            Time range selector and <strong>Check Now</strong> (records a metrics snapshot; the page also refreshes on
            an hourly cadence).
          </li>
          <li>
            <strong>Infrastructure</strong> — host CPU/memory, database size.
          </li>
          <li>
            <strong>API traffic</strong> — errors, latency, throughput.
          </li>
          <li>
            <strong>Model experience</strong> — slow requests, P95, slowest models table (links into API Logs).
          </li>
          <li>
            <strong>Code Interpreter</strong> — turns running and turns refused over the window, beside a live panel
            with leases held, capacity available and broker job counts. The chart is the number to set a ceiling
            from: utilisation at the moment the page loaded says nothing about this morning&apos;s peak. Availability
            is reported against whichever of the two ceilings is binding, and the panel says so when they disagree.
            The limits themselves are edited on <a href="#admin-code-interpreter">Code Interpreter</a>, not here — a
            page that refreshes itself every hour is no place for a half-filled form.
          </li>
          <li>
            <strong>Version</strong> — the build this host is running, on the line under the heading. Hover it to see
            the exact commit.
          </li>
        </ul>
        <h3>Which version am I running?</h3>
        <p>
          The version comes from the git release tag and is stamped into the image when it is built, so it cannot
          disagree with the code inside it. <code>install.sh</code> and <code>upgrade.sh</code> derive it with{" "}
          <code>git describe</code> and pass it to the build; the same value becomes the{" "}
          <code>org.opencontainers.image.version</code> label, so <code>docker inspect alpha-router:latest</code>{" "}
          answers the question without the application running.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Shown as</th>
              <th>Means</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>v1.0.1</code>
              </td>
              <td>A release: the checkout was exactly on that tag when the image was built</td>
            </tr>
            <tr>
              <td>
                <code>v1.0.1-3-gabc1234</code>
              </td>
              <td>Three commits past that tag — a branch checkout, not a release</td>
            </tr>
            <tr>
              <td>
                <code>…-dirty</code>
              </td>
              <td>The working tree had uncommitted changes at build time</td>
            </tr>
            <tr>
              <td>
                <code>unknown</code>
              </td>
              <td>Built outside the install/upgrade scripts, so no version was stamped in</td>
            </tr>
          </tbody>
        </DocsTable>
        <Note>
          The version is behind the admin guard (<code>GET /api/admin/version</code>) and deliberately absent from{" "}
          <code>/health</code> and <code>/ready</code>, which answer without a session — an exact build number is
          something an attacker uses to pick an exploit.
        </Note>
        <Note>
          Code Interpreter requests above the configured ceiling are rejected before provider billing with{" "}
          <code>HTTP 429</code> and <code>Retry-After</code>. Observability counters are also available via{" "}
          <code>GET /api/admin/operations/observability</code>.
        </Note>
      </>
    ),
  },
  {
    id: "upstream-connectivity",
    title: "Upstream connectivity",
    group: "Overview",
    content: (
      <>
        <h2>Upstream connectivity</h2>
        <p>
          How Alpharouter reaches a provider matters more than it looks. Chat is one long request on one connection, so
          it survives a flaky network almost by accident. Image, speech and especially video are not: an asynchronous
          video job is one create call plus a status call every few seconds, up to a few hundred requests for a single
          clip. If each one opens a brand-new TCP+TLS connection, any per-connection failure rate is multiplied by the
          number of calls, and a network that loses a small share of new connections stops the feature outright while
          chat still looks healthy.
        </p>
        <p>So provider calls share one connection policy:</p>
        <ul>
          <li>
            <strong>Connections are pooled and kept alive</strong>, so a whole video job costs one or two handshakes
            instead of hundreds.
          </li>
          <li>
            <strong>The connect budget is a few seconds, and establishing a connection is retried.</strong> A healthy
            handshake takes tens of milliseconds; a long connect timeout never recovers a connection, it only postpones
            the error. The retries cover the connect only and never re-send a request that already reached the
            provider, so a paid generation can never be submitted twice.
          </li>
          <li>
            <strong>A failed status check does not fail a running job.</strong> The clip is still rendering on the
            provider&apos;s side, so a transport error or a 429/5xx is retried; a 404 for an unknown job or a 401 for a
            revoked key is reported at once. Several consecutive failures still fail the job, and the job deadline
            applies throughout.
          </li>
        </ul>
        <h3>Settings</h3>
        <ul>
          <li>
            <code>PROVIDER_CONNECT_TIMEOUT_SECONDS</code> (default 5) — how long one handshake may take.
          </li>
          <li>
            <code>PROVIDER_CONNECT_RETRIES</code> (default 3) — extra connect attempts. <code>0</code> restores
            single-attempt behaviour.
          </li>
          <li>
            <code>PROVIDER_HTTP_TIMEOUT_SECONDS</code> and <code>OPENROUTER_MAX_CONNECTIONS</code> — the read budget and
            the pool ceiling, unchanged.
          </li>
        </ul>
        <p>
          On a network that drops some new connections, raise the <em>retries</em>, not the timeout. A longer timeout
          only makes each failure slower to report.
        </p>
        <h3>Diagnosing</h3>
        <p>
          Two counters on <code>/metrics</code> separate “the provider said no” from “we never reached the provider”,
          which need different people:
        </p>
        <ul>
          <li>
            <code>upstream_connect_failure</code> — a handshake was refused, black-holed or timed out. Normally zero.
          </li>
          <li>
            <code>video_poll_retry</code> — a video status call had to be retried. An occasional one is noise.
          </li>
        </ul>
        <Warn>
          A sustained non-zero <code>upstream_connect_failure</code> rate is a network problem on the host running
          Alpharouter, not a provider problem and not something the application can fix. Stateful firewalls, NAT layers
          (Docker Desktop&apos;s included) and TLS-inspecting antivirus are the usual causes. The connection policy
          makes the platform survive the condition; it does not repair it.
        </Warn>
        <Note>
          <code>HTTPS_PROXY</code> and <code>NO_PROXY</code> are honoured for provider API calls, so an egress that
          cannot be fixed can be routed around without a code change. They deliberately do <strong>not</strong> apply to
          downloads of generated media or any other user-supplied URL: those go through an SSRF-guarded client that
          pins the validated IP, and a proxy would hand the destination back to the proxy and defeat that check. Those
          hosts have to be reachable directly.
        </Note>
      </>
    ),
  },
  {
    id: "admin-database",
    title: "Database",
    group: "Overview",
    content: (
      <>
        <h2>Database</h2>
        <p>
          Path: <code>/admin/database</code>. Read-only monitor: connection status, engine, host CPU/RAM, DB size, ping,
          Alpharouter process RSS/CPU, and table row counts. Use <strong>Refresh</strong> to reload.
        </p>
      </>
    ),
  },
  {
    id: "admin-tickets",
    title: "Tickets",
    group: "Overview",
    content: (
      <>
        <h2>Tickets</h2>
        <p>
          Path: <code>/admin/tickets</code> (<strong>Overview → Tickets</strong>, the last item under Overview). People
          send support tickets from <strong>Support</strong> in the user panel (<code>/app/support</code>, see the User
          Manual); staff answer them here. The page has three tabs: <strong>Overview</strong> (opens first,{" "}
          <code>/admin/tickets</code>), <strong>Tickets</strong>, the queue (<code>/admin/tickets/list</code>), and{" "}
          <strong>Settings</strong> (<code>/admin/tickets/settings</code>).
        </p>
        <p>
          The menu item shows how many tickets need staff (9+ above nine). The number turns red while one of them is
          Urgent. It is checked every minute.
        </p>

        <h3>Who can do what</h3>
        <p>
          The <code>tickets</code> menu (Overview category) grants the page. The built-in <strong>Support</strong> role
          holds that menu and nothing else; a person whose only admin role is Support sees the admin panel with Tickets
          alone, plus the normal user panel.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Action</th>
              <th>Support</th>
              <th>Super Admin</th>
              <th>Read Only Super Admin</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>See the Overview, the queue, every ticket, its internal notes and images, and the settings</td>
              <td>Yes</td>
              <td>Yes</td>
              <td>Yes</td>
            </tr>
            <tr>
              <td>Reply, add internal notes, change status, priority and category, close</td>
              <td>Yes</td>
              <td>Yes</td>
              <td>No</td>
            </tr>
            <tr>
              <td>Assign to me, assign to someone else, unassign, bulk actions, be an assignee</td>
              <td>Yes</td>
              <td>Yes</td>
              <td>No</td>
            </tr>
            <tr>
              <td>Change the settings and the automatic reply</td>
              <td>No</td>
              <td>Yes</td>
              <td>No</td>
            </tr>
            <tr>
              <td>Delete one ticket, delete by filter or selection, delete all</td>
              <td>No</td>
              <td>Yes</td>
              <td>No</td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          Only active accounts work tickets. Settings changes and every delete are Super Admin only; the server checks
          this on every request. The Support role has no Reports access unless it is given that role too.
        </p>

        <h3>Overview</h3>
        <p>
          Ticket flow and support workload for a period, in numbers only: no ticket text. The controls are those of
          Activity:
        </p>
        <ul>
          <li>
            <strong>Period</strong> — from the past 15 minutes to the past year. The window ends now and is compared with
            the period of the same length right before it. Charts are hourly up to two days, daily up to a month and
            monthly for a year.
          </li>
          <li>
            <strong>Time zone</strong> — Local time (the server&apos;s time zone, as on Activity) or UTC.
          </li>
          <li>
            <strong>Filters</strong> — Assignee (or Unassigned), Department, Priority, Category and Status. Each applies
            to every number on the page; the line under the heading repeats the period, the filters and the time zone.
          </li>
          <li>
            <strong>Export</strong> — a CSV of the numbers on the page, and a link to the <em>Ticket summary</em> report
            for Excel, PDF or a schedule.
          </li>
        </ul>
        <p>
          When tickets need staff, a line under the heading reads <strong>&ldquo;5 need staff — open the
          queue&rdquo;</strong> and opens the Needs staff view.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Number</th>
              <th>Means</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Tickets opened</td>
              <td>Tickets created in the period.</td>
            </tr>
            <tr>
              <td>Resolved</td>
              <td>Tickets marked resolved in the period, by staff or by the person. Auto-closed tickets are not resolved.</td>
            </tr>
            <tr>
              <td>Open now</td>
              <td>Open, In progress and Waiting tickets now, against the number at the start of the period. The note says how many wait for a first answer.</td>
            </tr>
            <tr>
              <td>Median first reply</td>
              <td>From opening to the first staff reply, for tickets opened in the period. The automatic reply and internal notes never count.</td>
            </tr>
            <tr>
              <td>Median resolution</td>
              <td>From opening to resolved, for tickets resolved in the period.</td>
            </tr>
            <tr>
              <td>Auto-closed</td>
              <td>Tickets closed because the person did not answer, with their share of all tickets closed in the period.</td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          <strong>Colour shows better or worse, not up or down.</strong> More resolved tickets, fewer open, and shorter
          first reply and resolution times are green; the opposite is red. Tickets opened and auto-closed are grey: more
          of them is neither good nor bad.
        </p>
        <ul>
          <li>
            <strong>Top departments</strong> (tickets, still open, Urgent), <strong>Workload by assignee</strong> (open
            now and resolved in the period, with Unassigned last and its oldest wait) and <strong>First reply by
            priority</strong> (median).
          </li>
          <li>
            <strong>Tickets opened by priority</strong>, stacked per bucket.
          </li>
          <li>
            <strong>Flow and backlog</strong>: how tickets ended (resolved by support, resolved by the user,
            auto-closed; footer: reopened after resolve), the backlog by status (footer: the oldest ticket without a
            staff reply) and tickets by category (footer: the most common). These cards show no change badge.
          </li>
          <li>
            <strong>Explore</strong> on a card, or a name in a list, opens the queue with the same filters, for example
            one department.
          </li>
        </ul>

        <h3>The queue</h3>
        <p>
          <strong>Quick views</strong>, each with its count: <strong>Needs staff</strong>, <strong>Mine</strong>,{" "}
          <strong>Unassigned</strong>, <strong>All active</strong> and <strong>Closed</strong> (Resolved and Closed, no
          count). A ticket needs staff when it is new, or when the person replied after staff last answered; a staff
          reply, or a resolve or close, clears it. Needs staff is the number on the menu item. It lists Urgent tickets
          first, then whoever has waited longest; the other views list the latest activity first, 50 to a page.
        </p>
        <ul>
          <li>
            <strong>Search</strong> looks in the title, the messages (internal notes too), the reporter&apos;s name and
            username, and the number (<code>#1042</code> or <code>1042</code>).
          </li>
          <li>
            <strong>Filters</strong>: Priority, Category and Department (the reporter&apos;s department when the ticket
            was opened). Assignee and Status arrive as chips from the Overview; clear them with ✕.
          </li>
          <li>
            <strong>Export CSV</strong> downloads what the list shows, up to 50,000 rows, without message text: number,
            title, reporter, username, department, category, priority, status, assignee, created, updated, first reply,
            resolved, closed and closed reason.
          </li>
        </ul>
        <p>
          Click a ticket to open it beside the list: the reporter (name, username, department, email), the technical
          details the person chose to send (app version, browser, page), the Status, Priority, Category and Assignee
          controls, and the thread. A change of priority or category writes a line in the thread that only staff see;
          a status change is shown to the person too, and an assignment shows them only who is handling the ticket.
        </p>
        <p>
          <strong>Reply to user</strong> or <strong>Internal note</strong>. A reply is shown to the person (and emailed
          when that setting is on); with it you choose what happens next: <em>Status: automatic</em> (an Open ticket
          becomes In progress) or <em>Then: Waiting for user / In progress / Resolved / Closed</em>. A note is shown
          only to staff: never to the person, never emailed, and it changes nothing they see. Both can carry images,
          within the image settings.
        </p>
        <p>
          <strong>Last activity</strong> (the Updated column and the order of the list) is what the person can see:
          messages, replies and status changes. Staff-only changes — notes, priority, category, assignment — do not move
          it, so taking a ticket does not push it down the Needs staff view.
        </p>

        <h3>Assignment</h3>
        <p>
          A ticket can be assigned to an active person who can work tickets: the Support role or Super Admin. Read Only
          Super Admins and ordinary users are never listed. The Assignee menu shows <strong>Assign to me</strong> first,
          then the support team with each person&apos;s open count, then <strong>Unassign</strong>. An{" "}
          <strong>Assign to me</strong> link sits above the menu, and on unassigned rows of the list.
        </p>
        <ul>
          <li>Someone else assigns a ticket to a person: that person gets one email (when the setting is on).</li>
          <li>Assign to me, or picking yourself: no email.</li>
          <li>Reassigning: only the new assignee gets an email. Unassigning sends nothing.</li>
          <li>A bulk assign to someone else sends one email listing every ticket, not one per ticket.</li>
        </ul>
        <p>
          The assignment stands even when SMTP is off or fails. The thread says <em>email queued</em>,{" "}
          <em>email sent</em> or <em>email not sent</em>; a failure is also written to Admin Logs. The person sees only
          &ldquo;Majid Arasskhani is handling your ticket&rdquo;. When someone can no longer work tickets (Support role
          removed, account disabled or purged), their active tickets become unassigned within 15 minutes, with a line in
          the thread.
        </p>

        <h3>Bulk actions</h3>
        <p>
          Tick tickets on the page to get the bulk bar: <strong>Assign to me</strong>, <strong>Assign…</strong> (one
          email to that person), <strong>Close</strong> (after a confirmation) and, for a Super Admin,{" "}
          <strong>Delete…</strong>. Up to 200 tickets at a time.
        </p>

        <h3>Statuses and the lifecycle</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Status</th>
              <th>The person sees</th>
              <th>Gets there when</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Open</td>
              <td>Open</td>
              <td>The ticket is new, the person answers a ticket waiting for them, or they reopen it.</td>
            </tr>
            <tr>
              <td>In progress</td>
              <td>In progress</td>
              <td>Staff reply to an Open ticket (or choose it).</td>
            </tr>
            <tr>
              <td>Waiting for user</td>
              <td>Waiting for you</td>
              <td>Staff choose it, usually with a reply that asks something.</td>
            </tr>
            <tr>
              <td>Resolved</td>
              <td>Resolved</td>
              <td>Staff choose it, or the person clicks <em>It works — mark resolved</em>.</td>
            </tr>
            <tr>
              <td>Closed</td>
              <td>Closed</td>
              <td>Staff close it, or it closes by itself (below).</td>
            </tr>
          </tbody>
        </DocsTable>
        <ul>
          <li>
            <strong>Auto-close.</strong> A ticket Waiting for user closes after the number of days in Settings (default
            7) without a reply, with the line &ldquo;Closed automatically: no reply in 7 days&rdquo;. Each staff reply
            while it waits starts the days again, and nothing closes while Support is switched off. The person sees a
            countdown while it waits; when the user email is on, they are emailed that it closed.
          </li>
          <li>
            <strong>Reopen.</strong> The person reopens a Resolved or Closed ticket by replying within the reopen window
            (default 14 days, counted from when it was resolved, or closed if it never was). The thread says who
            reopened it. After the window they open a new ticket. Staff can also move an ended ticket back to an active
            status.
          </li>
          <li>
            <strong>Resolved closes.</strong> A Resolved ticket becomes Closed once its reopen window has passed (&ldquo;Closed:
            resolved 14 days ago&rdquo;); it can no longer be reopened.
          </li>
        </ul>
        <p>
          These run every 15 minutes, so a ticket may close up to a quarter of an hour after its time. People cannot
          delete their own tickets; they can mark them resolved.
        </p>

        <h3>Settings</h3>
        <p>
          Everyone with the menu can read the settings; only a Super Admin can save them. Each save is recorded in Admin
          Logs with the values before and after.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>Default</th>
              <th>Range</th>
              <th>Meaning</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Tickets on</td>
              <td>On</td>
              <td>On / off</td>
              <td>
                Off hides Support from every account: people can neither send nor read tickets until it is on again,
                and no ticket email reaches them. Existing tickets stay and staff still see and work the queue, under a
                &ldquo;Support is off&rdquo; warning on every Tickets tab. The auto-close and the close after the reopen
                window wait; when Support is turned on again, every ticket waiting for its person gets its full
                auto-close days from that moment (Admin Logs records how many). Retention keeps running.
              </td>
            </tr>
            <tr>
              <td>Tickets a person may open per hour</td>
              <td>5</td>
              <td>1–100</td>
              <td>A person&apos;s replies have a fixed limit of their own: 60 an hour, over all their tickets.</td>
            </tr>
            <tr>
              <td>Open tickets a person may have at once</td>
              <td>20</td>
              <td>1–200</td>
              <td>Open, In progress and Waiting tickets.</td>
            </tr>
            <tr>
              <td>Reopen a resolved ticket within (days)</td>
              <td>14</td>
              <td>1–90</td>
              <td>The reopen window, for Resolved and Closed tickets.</td>
            </tr>
            <tr>
              <td>Close tickets waiting for the user after (days)</td>
              <td>7</td>
              <td>1–60</td>
              <td>Calendar days.</td>
            </tr>
            <tr>
              <td>Delete closed tickets and their images after (days)</td>
              <td>365</td>
              <td>0–3650</td>
              <td>
                0 keeps them. Any other value must be at least the reopen window, so a ticket is never deleted while its
                reporter may still reopen it.
              </td>
            </tr>
            <tr>
              <td>Send new tickets to</td>
              <td>Nobody</td>
              <td>Up to 20 addresses</td>
              <td>Who is emailed about new tickets.</td>
            </tr>
            <tr>
              <td>Also email them when a user replies</td>
              <td>On</td>
              <td>On / off</td>
              <td>The same addresses hear about the person&apos;s replies.</td>
            </tr>
            <tr>
              <td>Only for priority at least</td>
              <td>Normal</td>
              <td>Low–Urgent</td>
              <td>Tickets below this priority are not emailed to those addresses.</td>
            </tr>
            <tr>
              <td>Email a person when someone else assigns a ticket to them</td>
              <td>On</td>
              <td>On / off</td>
              <td>Never for Assign to me.</td>
            </tr>
            <tr>
              <td>Email the user when support replies or changes the status of their ticket</td>
              <td>Off</td>
              <td>On / off</td>
              <td>Off: the person sees the count on Support in the app.</td>
            </tr>
            <tr>
              <td>Accepted types</td>
              <td>PNG, JPG / JPEG, WEBP, GIF</td>
              <td>At least one of these</td>
              <td>The list can be narrowed, never widened.</td>
            </tr>
            <tr>
              <td>Largest image (MB)</td>
              <td>5</td>
              <td>1–10</td>
              <td>Per image.</td>
            </tr>
            <tr>
              <td>Images per message</td>
              <td>5</td>
              <td>1–10</td>
              <td>For the person and for staff.</td>
            </tr>
            <tr>
              <td>Largest side (px)</td>
              <td>4096</td>
              <td>512–8192</td>
              <td>
                Never more than the platform&apos;s image limit (<code>MAX_IMAGE_SIDE_PX</code>, 4096 by default): a
                higher value is saved as that limit. Images over the platform&apos;s pixel limit (
                <code>MAX_IMAGE_PIXELS</code>) are refused too.
              </td>
            </tr>
            <tr>
              <td>Automatic first reply</td>
              <td>On</td>
              <td>Up to 2000 characters</td>
              <td>See below. It cannot be on with an empty text.</td>
            </tr>
            <tr>
              <td>Categories</td>
              <td>Bug, Problem, Question, Feature request</td>
              <td>1–20 names, up to 40 characters each</td>
              <td>
                Names are unique (ignoring case). Click a name to rename it; renaming or removing one does not change
                tickets that already have it, but they cannot be moved back to a category no longer offered.
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <h4>Automatic first reply</h4>
        <p>
          Added at once to every new ticket, as &ldquo;Support team · automatic reply&rdquo;. Placeholders:{" "}
          <code>{"{name}"}</code>, <code>{"{number}"}</code> (as <code>#1042</code>), <code>{"{title}"}</code>,{" "}
          <code>{"{priority}"}</code> and <code>{"{category}"}</code>. It does not change the status and is never the
          first reply in the Overview or the reports. It is emailed to the person only when{" "}
          <em>Email the user</em> is on; otherwise it shows in the app only.
        </p>

        <h3>Images</h3>
        <p>
          Tickets take screenshots, nothing else. A file is kept only if its name and its bytes are both an accepted
          type, it is within the size, side and pixel limits, it decodes as an image, and the malware scan (ClamAV)
          passes. SVG, HEIC, HTML, executables and every other type are always refused. What is stored is a clean PNG
          drawn from the pixels: no EXIF, location or camera data, and only the first frame of a GIF. If one file of a
          message is refused, none is kept.
        </p>
        <p>
          Images are stored under <code>tickets/</code> in object storage, outside the person&apos;s Media and its
          quota. They are served only to the ticket&apos;s owner (never an image of an internal note) and to those who
          can open Tickets; anyone else gets &ldquo;not found&rdquo;.
        </p>

        <h3>Email notifications</h3>
        <p>
          All ticket emails go through the <a href="#admin-smtp">SMTP Server</a>, in the background after the change is
          saved: a slow or broken mail server never holds up or undoes a ticket change. They are plain text and carry
          the number, title, priority, category, who asked, a 500-character excerpt and a link. Never an image, never
          an internal note. Links use <code>FRONTEND_URL</code>.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Who</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>The addresses in Send new tickets to</td>
              <td>
                A new ticket, and (when on) the person&apos;s replies, at or above the minimum priority. The first
                address is in To, the others in Cc.
              </td>
            </tr>
            <tr>
              <td>An assignee</td>
              <td>Someone else assigned them a ticket (one email for a bulk assign).</td>
            </tr>
            <tr>
              <td>The person (only with Email the user on)</td>
              <td>
                The automatic reply, a staff reply, their ticket resolved or its status changed by staff, a bulk close,
                and an auto-close. Never while Support is switched off.
              </td>
            </tr>
          </tbody>
        </DocsTable>

        <h3>Deleting</h3>
        <p>
          Super Admin only. A deleted ticket goes with its messages and images, for good; the person no longer sees it,
          and reports for past periods count fewer tickets.
        </p>
        <ul>
          <li>
            <strong>One ticket</strong> — <strong>Delete…</strong> in the ticket panel, after a confirmation.
          </li>
          <li>
            <strong>By filter</strong> — <strong>Delete by filter…</strong> on the queue (it starts from the
            queue&apos;s filters) or in Settings. Filters: Status (Resolved and Closed when none is chosen), last
            activity before a date, Priority, Category, Department and Assignee. <strong>Count the tickets</strong>{" "}
            shows how many tickets, messages and images (with their size) would go, and offers{" "}
            <em>Export these as CSV first</em>. Open, In progress and Waiting tickets are left out unless the filter
            names them, and then a warning shows.
          </li>
          <li>
            <strong>Selected</strong> — <strong>Delete…</strong> in the bulk bar, with the same count.
          </li>
          <li>
            To confirm a filter or a selection, type <code>DELETE &lt;n&gt; TICKETS</code> (for example{" "}
            <code>DELETE 37 TICKETS</code>). The server counts again: if the number changed, nothing is deleted and you
            are asked again. The confirmation is valid for 10 minutes and only for the person and the scope counted. A
            ticket that leaves the scope meanwhile (its reporter reopened it) stays.
          </li>
          <li>
            <strong>Delete all tickets…</strong> in Settings — two confirmations, then the typed phrase{" "}
            <code>DELETE ALL TICKETS</code>, checked again on the server. Every ticket, open or closed.
          </li>
        </ul>
        <p>
          Every delete is recorded in Admin Logs <em>before</em> anything goes, with the scope, the counts and the ticket
          numbers, never a title or text. Tickets are deleted in batches of 200; their images leave object storage
          right after each batch.
        </p>

        <h3>Retention and purged users</h3>
        <ul>
          <li>
            The nightly <code>ticket_retention</code> job (04:50 server time) deletes Closed tickets older than the
            retention setting, counted from the closing date, with their images. Open tickets are never deleted by time.
            Each run that deletes something is recorded in the Governance trail of Admin Logs (
            <code>governance.retention.support_tickets.purged</code>).
          </li>
          <li>
            The <a href="#admin-retention">Retention Policy</a> page shows the ticket window read-only; it is set here.
          </li>
          <li>
            When an account is permanently deleted from <a href="#admin-deleted-users">Deleted Users</a>, its tickets
            and their images are deleted with it.
          </li>
        </ul>

        <h3>Reports</h3>
        <p>
          <a href="#admin-reports">Reports</a> has a <strong>Support tickets</strong> category, with the same metric
          rules as the Overview and aggregates only (no titles or text):
        </p>
        <ul>
          <li>
            <strong>Ticket summary</strong> — per category: opened, resolved, closed, still open, Urgent and High,
            auto-closed, median first reply and median resolution.
          </li>
          <li>
            <strong>Tickets by department</strong> — tickets per reporter department, with the share still open.
          </li>
          <li>
            <strong>Support performance</strong> — per support person: tickets handled, median first reply, median
            resolution and open backlog.
          </li>
        </ul>

        <h3>Admin Logs</h3>
        <p>
          Every staff change is in <a href="#admin-activity-logs">Admin Logs</a> (resource type <code>tickets</code>),
          with ticket numbers, counts and the fields that changed, never a title, a message or a note:
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Action</th>
              <th>Recorded when</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>ticket_replied</code>, <code>ticket_note_added</code>
              </td>
              <td>A reply or an internal note (with the status change it made)</td>
            </tr>
            <tr>
              <td>
                <code>ticket_updated</code>
              </td>
              <td>Status, priority or category changed</td>
            </tr>
            <tr>
              <td>
                <code>ticket_assigned</code>, <code>ticket_unassigned</code>
              </td>
              <td>One ticket assigned or unassigned</td>
            </tr>
            <tr>
              <td>
                <code>tickets_bulk_assign_to_me</code>, <code>tickets_bulk_assign</code>,{" "}
                <code>tickets_bulk_close</code>
              </td>
              <td>A bulk action</td>
            </tr>
            <tr>
              <td>
                <code>ticket_assignment_email_failed</code>
              </td>
              <td>An assignment email could not be sent</td>
            </tr>
            <tr>
              <td>
                <code>tickets_exported</code>
              </td>
              <td>A CSV export of the queue</td>
            </tr>
            <tr>
              <td>
                <code>tickets_settings_updated</code>
              </td>
              <td>Settings saved (before and after)</td>
            </tr>
            <tr>
              <td>
                <code>ticket_deleted</code>, <code>tickets_deleted</code>, <code>tickets_deleted_all</code>
              </td>
              <td>One ticket, a filter or selection, or every ticket deleted</td>
            </tr>
          </tbody>
        </DocsTable>

        <Warn>
          <p>Limits to know:</p>
          <ul>
            <li>Only images can be attached. A message cannot be edited or deleted on its own.</li>
            <li>The reporter&apos;s name, email and department are a snapshot taken when the ticket is opened.</li>
            <li>What the person does (open, reply, resolve) is in the ticket&apos;s thread, not in Admin Logs.</li>
            <li>
              Not part of Tickets: SLA timers, canned replies, replying by email, satisfaction ratings, merging tickets,
              teams, Slack or Teams webhooks, and a link in the browser extension.
            </li>
          </ul>
        </Warn>
      </>
    ),
  },

  // ── Agents & Knowledge ────────────────────────────────────────────────────
  {
    id: "agents-knowledge-overview",
    title: "Agents & Knowledge overview",
    group: "Agents & Knowledge",
    content: (
      <>
        <h2>Agents &amp; Knowledge overview</h2>
        <p>
          Path: <code>/admin/agents</code>. This area governs specialist behavior, immutable configuration versions,
          authorized Knowledge releases, Tool contracts, evaluation gates, and runtime evidence.
        </p>
        <ul>
          <li>
            <strong>Overview</strong> — KPIs and last-24-hour runtime health. The Knowledge number counts live
            documents only (<code>draft</code>, <code>active</code>, <code>superseded</code>), not revoked or deleted
            rows. Runtime tiles for Turns, Guardrail blocked, and Failed open <strong>Audit</strong> with matching
            Runtime filters; Success rate is a derived percentage and is not a link. Below the quick-start cards,
            <strong>Agent spend</strong> sums chat-turn cost for the same 24 hours (not Knowledge ingest). Top Agents
            open that Agent’s Activity dashboard.
          </li>
          <li>
            <strong>Agent Studio</strong> — create or clone a draft, edit the operator policy form, bind Knowledge,
            submit for review, publish, and roll back. The Agent ⋮ menu includes the same <strong>Activity</strong>
            usage dashboard as Users and Connections, scoped to that Agent’s chat turns.
          </li>
          <li>
            <strong>Knowledge Bases</strong> — upload and review documents, publish indexed releases, configure
            connectors, and retry durable jobs. Removing a file from Documents is a <em>revoke</em>, not a hard delete.
          </li>
          <li>
            <strong>Tool Registry</strong> — versioned schemas, side-effect classification, approvals, and execution
            limits.
          </li>
          <li>
            <strong>Evaluations</strong> — versioned FA/EN golden datasets, deterministic scorecards, and publish-gate
            readiness.
          </li>
          <li>
            <strong>Approvals</strong> — maker-checker queues for Agent versions, Knowledge bindings, document
            versions (including project Resource uploads), and tools. Each card shows the submitter&apos;s name (display
            name or username), not a user id.
          </li>
          <li>
            <strong>Audit</strong> — append-only lifecycle evidence, legal holds, retention, and metadata-only runtime
            outcomes (blocked/failed turns). This is not the usage/spend Activity page.
          </li>
        </ul>
        <Note>
          New Agents are configuration work in Agent Studio: create the Agent and its draft
          version, curate a Knowledge Base and evaluation set, complete approvals, then publish.
          No application code change is required.
        </Note>
        <h3>Leaving the platform out of a deployment</h3>
        <p>
          <code>AGENTS_PLATFORM_ENABLED</code> in <code>.env</code> is <strong>on by default</strong>. Set it to{" "}
          <code>false</code> only for a deployment that does not use Agents at all. Off means off everywhere rather
          than merely hidden: the agent, knowledge, tool-registry, evaluation and governance routers are never
          mounted (their paths answer <code>404</code>, not <code>403</code>), a chat request carrying agent fields
          is refused at preflight, and this whole sidebar section disappears — for every role, Super Admin included,
          because there is nothing behind it to open. The <code>knowledge_scheduler</code> service still runs its
          workers either way.
        </p>
        <Warn>
          Because the section disappears rather than greying out, a missing feature and a missing permission look
          identical from the sidebar. If an administrator reports that Agents &amp; Knowledge is not there, check
          this setting before looking at their role:{" "}
          <code>docker compose exec alpha-router printenv AGENTS_PLATFORM_ENABLED</code>. Changing it in{" "}
          <code>.env</code> and restarting the application containers is enough — no rebuild — and the operator
          needs to reload the page so the session is read again. After an upgrade, <code>upgrade.sh</code> adds new
          keys from <code>.env.example</code> but does <strong>not</strong> overwrite values already in{" "}
          <code>.env</code>, so a host that once set <code>AGENTS_PLATFORM_ENABLED=false</code> for a lab stays off until
          you set it back to <code>true</code> explicitly.
        </Warn>
      </>
    ),
  },
  {
    id: "agent-studio",
    title: "Agent Studio",
    group: "Agents & Knowledge",
    content: (
      <>
        <h2>Agent Studio</h2>
        <p>
          Path: <code>/admin/agents/studio</code>. Published versions are immutable. Edit a <strong>draft</strong>, or
          use <strong>Clone to draft</strong> on a published version, then publish the new version when review is
          complete.
        </p>
        <h3>Policy form</h3>
        <p>
          The primary editor is an operator form: primary model, routing keywords (chip list), example questions,
          English/Persian disclaimers, and retrieval toggles (enabled, require evidence, citations required). Raw policy
          JSON stays under collapsed <strong>Advanced policy JSON</strong>. Do not use the form to weaken fail-closed
          citation or guardrail hooks; those remain platform policy.
        </p>
        <h3>Knowledge bindings</h3>
        <ul>
          <li>
            On a draft, <strong>+ Add knowledge</strong> opens a search-and-select modal. Already-bound Knowledge Bases
            are hidden. Binding still requires Knowledge (and, for sensitive KBs, domain) approval unless Super Admin
            break-glass auto-approves.
          </li>
          <li>
            Draft chips include ×. Confirming sets the binding to <code>revoked</code> and writes audit; the row is not
            hard-deleted (unique constraint on version + Knowledge Base). Adding the same KB later reactivates that row.
          </li>
          <li>
            Published versions are read-only. Clone to draft, then add or remove bindings on the new draft. Clone copies
            live bindings and skips revoked/suspended ones.
          </li>
        </ul>
        <h3>Activity (usage)</h3>
        <p>
          The Agent ⋮ menu <strong>Activity</strong> item opens the same spend/requests/tokens dashboard used for Users,
          Connections, API Keys, and Groups, filtered to this Agent’s chat turns. Path:{" "}
          <code>/admin/agents/&lt;agent-id&gt;/activity</code>. Filters that still apply: user, model, API key, app, and
          success/fail. Group-by is omitted because the page is already scoped to one Agent.
        </p>
        <Note>
          Agent Activity counts chat-turn cost linked through <code>agent_runs</code>. It does not include Knowledge
          embedding or index-build jobs. For blocked-turn reasons, use <strong>Audit</strong>, not Activity.
        </Note>
      </>
    ),
  },
  {
    id: "knowledge-release-workflow",
    title: "Knowledge release workflow",
    group: "Agents & Knowledge",
    content: (
      <>
        <h2>Knowledge release workflow</h2>
        <ol>
          <li>Set the Knowledge Base owner, sensitivity, retention, and explicit ACL. Deny always wins.</li>
          <li>Upload an authoritative revision or configure a connector. Source bytes enter encrypted quarantine.</li>
          <li>
            Wait for malware, format, parser, OCR (when required), and prompt-injection checks. Failed jobs are visible
            and retriable; unsafe content remains unavailable.
          </li>
          <li>
            A reviewer other than the uploader approves the immutable document version. Blocked injection findings need
            an explicit recorded override.
          </li>
          <li>
            Create a release from reviewed versions. A different publisher submits the release for dense/sparse indexing.
          </li>
          <li>
            The worker builds and validates a blue/green Qdrant index, switches the alias atomically, and only then marks
            the release published.
          </li>
        </ol>
        <p>
          Removing a PDF from Documents is <strong>revoke</strong>: the document leaves retrieval immediately, but the
          row remains for audit and retention. After the configured days, <strong>Run cleanup</strong> purges stored
          files and vectors and marks the document <code>deleted</code> (hidden from the Documents list). The Overview
          Knowledge KPI ignores both <code>revoked</code> and <code>deleted</code> so it matches live corpus size.
        </p>
        <Note>
          Project <strong>Resources</strong> uploads use the same scan/extract/review path, stored on a private internal
          Knowledge Base per project. Approving the document version (Published) is what project members wait for.
          Ordinary project chat may then inject short PostgreSQL excerpts; it does <em>not</em> query the Qdrant release
          index. Bind that Knowledge Base to an Agent and publish a release only when specialist retrieval should use it.
        </Note>
        <Warn>
          PostgreSQL is the source of truth and Qdrant is rebuildable derived state. Never mark a release or index active
          manually to work around a failed job. Fix the dependency, retry the durable job, and preserve its audit trail.
        </Warn>
      </>
    ),
  },
  {
    id: "agent-evaluation-workflow",
    title: "Evaluation and publish gates",
    group: "Agents & Knowledge",
    content: (
      <>
        <h2>Evaluation and publish gates</h2>
        <p>
          Path: <code>/admin/agent-evaluations</code>. Publish-gate datasets must include Persian and English cases
          covering routing, retrieval, citation, abstention, ACL, and prompt injection. Active datasets are immutable;
          create a new dataset version to change expectations.
        </p>
        <ol>
          <li>Import or replace cases while the dataset is a draft and review every expected document-version ID.</li>
          <li>Activate the curated dataset to freeze its snapshot.</li>
          <li>Run the exact Agent version and upload observations for every enabled case.</li>
          <li>
            Confirm retrieval recall@10, routing accuracy, abstention, citation integrity, injection resistance, case
            pass rate, and zero ACL leaks meet the configured thresholds.
          </li>
          <li>Complete independent human review when required. A passing run applies only to that immutable snapshot and
            Agent-version fingerprint.</li>
        </ol>
        <Note>
          Publishing or rolling back an Agent version fails closed when any active publish-gate dataset lacks a passing,
          current evaluation.
        </Note>
      </>
    ),
  },
  {
    id: "agent-operations",
    title: "Agent operations & incidents",
    group: "Agents & Knowledge",
    content: (
      <>
        <h2>Agent operations &amp; incidents</h2>
        <p>
          Path: <code>/admin/agent-activity</code> (<strong>Audit</strong> in the sidebar). Runtime health on Overview
          deep-links here with <code>?source=runtime&amp;since_hours=24</code> and, for blocked or failed tiles,{" "}
          <code>status=blocked</code> or <code>status=failed</code>. Events are metadata-only: Agent name, reason code
          (for example <code>citation_validation_failed</code>), retrieval outcome, and guardrail evidence. Prompts and
          provider output are not stored.
        </p>
        <ul>
          <li>
            Scrape <code>/metrics</code> with its production Bearer token. Alert on failed Agent runs, retrieval failure,
            queue backlog/dead letters, ACL denials, and latency/error-budget burn.
          </li>
          <li>
            Correlate JSON logs with <code>x-request-id</code>, trace ID, and span ID. Prompts, retrieved text, secrets,
            and credentials are intentionally absent from telemetry.
          </li>
          <li>
            When citation integrity fails closed, the user sees a localized safe message (English or Persian) instead of
            the uncited model output. Do not relax fail-closed citation rules to make the KPI look healthier; fix
            retrieval, the draft prompt, or the Knowledge binding.
          </li>
          <li>
            For bad knowledge, revoke the document, verify it leaves the active release/index, and rerun citation/ACL
            evaluations. Apply a legal hold before retention when evidence must be preserved.
          </li>
          <li>
            For a bad Agent version, stop new publication, roll back only to a version that passes all current active
            gates, and verify UI plus <code>/v1/chat/completions</code>.
          </li>
          <li>
            Restore PostgreSQL, SeaweedFS, Redis durability as applicable, then rebuild Qdrant indexes from authoritative
            releases. Validate aliases and point counts before reopening traffic.
          </li>
        </ul>
      </>
    ),
  },

  // ── Models & API ──────────────────────────────────────────────────────────
  {
    id: "admin-connections",
    title: "Connections",
    group: "Models & API",
    content: (
      <>
        <h2>Connections</h2>
        <p>
          Path: <code>/admin/connections</code>. Each connection stores a provider type, encrypted API key, optional base
          URL, and sync schedule.
        </p>
        <p>
          The page has two tabs, because a connection is one of two kinds, fixed when it is created:{" "}
          <strong>Model providers</strong> (the models people chat with, under a <em>Model API key</em>) and{" "}
          <strong>Web search</strong> (the services the chat&apos;s Web Search asks, under a <em>Web Search API key</em>
          ). Each tab has its own <strong>+ New</strong> button and its own form, so a search key cannot end up on a
          model connection by mistake; the form also warns when a key looks like the other kind&apos;s. A web search
          connection has no models to sync. See <a href="#admin-web-search">Web search &amp; web fetch</a>.
        </p>
        <h3>Create / edit</h3>
        <ul>
          <li>Name, provider (for example <code>openrouter</code>, <code>openai</code>, <code>custom</code>)</li>
          <li>Base URL (optional; provider defaults apply when empty)</li>
          <li>
            API key (leave blank on edit to keep the existing key; a provider that needs none, such as a local Ollama,
            may be saved without one)
          </li>
          <li>Sync interval in hours (<code>0</code> = manual sync only)</li>
        </ul>
        <h3>Actions</h3>
        <ul>
          <li>
            <strong>Sync now</strong> — fetch models/pricing from the provider (UI “flash” briefly disables catalog
            rows during refresh).
          </li>
          <li>
            <strong>Enable / Disable</strong> — toggles the connection and its models.
          </li>
          <li>
            <strong>Activity</strong> (<code>/admin/connections/&lt;id&gt;/activity</code>) / changelog — usage for
            models on this connection and audit of connection changes.
          </li>
        </ul>
        <Warn>
          Creating a connection does not sync automatically — run <strong>Sync now</strong> before enabling models for
          users.
        </Warn>
      </>
    ),
  },
  {
    id: "admin-web-search",
    title: "Web search & web fetch",
    group: "Models & API",
    content: (
      <>
        <h2>Web search &amp; web fetch</h2>
        <p>
          Path: <code>/admin/connections</code>, <strong>Web search</strong> tab. The chat&apos;s <em>Web Search</em>{" "}
          asks the search services set up here; <em>Web Fetch</em> reads the pages themselves and needs no service.
        </p>
        <h3>Search services</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Service</th>
              <th>Needs</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Brave Search</td>
              <td>Web Search API key</td>
              <td>An independent index; a free tier and paid plans.</td>
            </tr>
            <tr>
              <td>Tavily</td>
              <td>Web Search API key</td>
              <td>A search API made for AI answers; returns page extracts.</td>
            </tr>
            <tr>
              <td>Google Programmable Search</td>
              <td>API key and the engine&apos;s id (<code>cx</code>)</td>
              <td>
                Stored as <code>google_pse</code>, apart from Gemini&apos;s <code>google</code> model provider. Create
                the engine at programmablesearchengine.google.com and set it to search the whole web.
              </td>
            </tr>
            <tr>
              <td>SearXNG</td>
              <td>The server&apos;s address, no key</td>
              <td>
                A self-hosted metasearch server with its JSON format enabled. With the optional Compose profile,
                register <code>http://searxng:8080</code> as the address (from the <code>alpha-router</code> container).
                One on a private address is refused by the server&apos;s SSRF guard unless{" "}
                <code>ALLOW_SSRF_PRIVATE_RANGES=true</code> is set — do that only for a server you trust.
              </td>
            </tr>
            <tr>
              <td>DuckDuckGo</td>
              <td>Nothing</td>
              <td>
                No official API: free, but it may slow down or refuse busy servers. Only DuckDuckGo itself is asked.
                Best kept as the fallback.
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>The order a search asks in</h3>
        <ul>
          <li>
            Active search connections by <strong>priority</strong> (a lower number first), then DuckDuckGo when the{" "}
            <strong>DuckDuckGo fallback</strong> switch is on (it is, by default). The tab shows the resulting order.
            Changing a connection to another service asks for that service&apos;s own key.
          </li>
          <li>
            A service that fails — a wrong key, a used-up quota, a timeout — passes the search to the next; when none
            answers, the model is told why and says so to the person instead of answering as if it had searched.
          </li>
          <li>
            With no active search connection and the fallback off, Web Search shows switched off in the composer,
            with the reason.
          </li>
          <li>
            <strong>Test</strong> runs a real search with what the form holds (or a saved connection), and shows the
            results, the time it took or the service&apos;s error.
          </li>
        </ul>
        <h3>Pricing</h3>
        <p>
          Each search is metered against the person, their plan and the API key they used, as{" "}
          <code>service_type=web_search</code> with <code>provider_type</code> set to the service and{" "}
          <code>model_id</code> to <code>&lt;service&gt;-search</code>, at the connection&apos;s{" "}
          <strong>price per request</strong> (USD; DuckDuckGo is free). A page read is metered as{" "}
          <code>service_type=web_fetch</code>, <code>provider_type=direct_http</code>.
        </p>
        <h3>How the chat uses them</h3>
        <ul>
          <li>
            With a model that calls functions, the model is offered <code>web_search</code> and{" "}
            <code>web_fetch</code> and decides itself: it writes its own queries — a follow-up is searched for what it
            means, and small talk is not searched — and reads pages the person linked or its searches found, never an
            address it makes up (one written from a page could carry the chat&apos;s contents away). A turn allows 3
            searches, 3 page reads and 6 rounds, each search 45 s and each page 30 s; every round is priced against
            the budget before it is asked. Then it answers from what it found. The model&apos;s calls run on the server and never
            reach the browser.
          </li>
          <li>
            A model without function calling gets one search of the person&apos;s own words, made before it is asked.
          </li>
          <li>
            Web Fetch reads up to three links the person typed (not links inside an attached file), through the SSRF
            guard, up to <code>MAX_WEB_FETCH_BYTES</code> per page; a PDF is read as a document.
          </li>
          <li>
            Results and pages reach the model fenced as untrusted data, after the platform&apos;s rules. The chat shows
            what is being searched or read, and lists the sources under the answer; they are kept with the saved
            answer.
          </li>
        </ul>
        <Note>
          Privacy: the queries — written by the model from the conversation — go to the search service chosen, under
          its own terms; pages are read from this server&apos;s address. Turn Web Search off for a group in{" "}
          <a href="#admin-chat-tools">Chat Tools</a> if that is not acceptable for them.
        </Note>
        <h3>What is recorded</h3>
        <p>
          Creating, changing and deleting a search connection are audited like any connection (its priority, price
          and engine id included, never its key); the fallback switch is audited as{" "}
          <code>web_search_settings_updated</code>.
        </p>
        <h3>Local SearXNG (optional Compose profile)</h3>
        <p>
          SearXNG is a self-hosted metasearch engine. Alpharouter does not start it by default; you opt in with the{" "}
          <code>searxng</code> Compose profile, then register <code>http://searxng:8080</code> as a Web search
          connection. Use this on trusted local or LAN hosts only unless you expose SearXNG through your own HTTPS edge.
        </p>
        <ol>
          <li>
            In the install directory <code>.env</code>, set <code>ALLOW_SSRF_PRIVATE_RANGES=true</code> so the app may
            call a private Docker URL (leave <code>false</code> on a public multi-tenant host unless you understand the
            SSRF trade-off). Optional: <code>SEARXNG_PORT=8888</code> for the host port.
          </li>
          <li>
            Start SearXNG: <code>docker compose --profile searxng up -d searxng</code>
          </li>
          <li>
            Restart the app container so it reads <code>.env</code>:{" "}
            <code>docker compose up -d alpha-router</code>
          </li>
          <li>
            Smoke-test JSON from the host:{" "}
            <code>curl -sS &quot;http://127.0.0.1:8888/search?q=test&amp;format=json&quot; | head -c 400</code>
          </li>
          <li>
            Register the connection — either run the idempotent seed from the repo root:{" "}
            <code>docker compose exec -T alpha-router python &lt; backend/scripts/seed_local_searxng_connection.py</code>
            , or in this tab add <strong>SearXNG (self-hosted)</strong> with address{" "}
            <code>http://searxng:8080</code> and run <strong>Test</strong>.
          </li>
          <li>
            Turn off <strong>DuckDuckGo fallback</strong> if you want searches to use only your connections; grant{" "}
            <strong>Web search</strong> in <a href="#admin-chat-tools">Chat Tools</a> for the users who need it.
          </li>
        </ol>
        <Note>
          If <strong>SearXNG (self-hosted)</strong> does not appear in the add-connection list, the UI bundle is from an
          older release — run <code>./scripts/upgrade.sh --prod</code> (or pull a current registry image) and hard-refresh
          the browser.
        </Note>
      </>
    ),
  },
  {
    id: "admin-models",
    title: "Models",
    group: "Models & API",
    content: (
      <>
        <h2>Models</h2>
        <p>
          Path: <code>/admin/models</code>. Catalog entries synced from Connections. Input/output cost per 1K tokens is
          displayed read-only from the provider.
        </p>
        <ul>
          <li>Search and kind filters (chat, image, …).</li>
          <li>
            <strong>New</strong> — dropdown of <code>1d</code> / <code>3d</code> / <code>7d</code> /{" "}
            <code>14d</code> / <code>30d</code> shows models first listed in Alpha Router in that
            window. Existing catalog rows without a first-seen time stay hidden from this filter.
          </li>
          <li>Browse (tiles) or table view; per-model enable toggle.</li>
          <li>
            Bulk edit: turn ON, OFF, or delete selected models — the practical way to approve a batch after a sync
            brings in new ones.
          </li>
          <li>
            <strong>Set Default</strong> — select one public, enabled, text-capable model. New chats use it only when
            the user has not chosen a personal default. Existing user defaults are never overwritten.
          </li>
          <li>
            <strong>Access</strong> — Public (all users) or Private (assigned users and/or groups only). Super admins
            always see private models. Gateway keys inherit the owner&apos;s catalog access; they cannot widen access
            beyond the owner through key settings.
          </li>
          <li>
            Bulk <strong>Private</strong> asks who the models are private <em>to</em>, in the same step. The dialog
            opens on the access the selection already has, so you can remove an audience as easily as add one, and it
            marks any entry that currently covers only some of the selected models.
          </li>
          <li>
            <strong>Code Interpreter</strong> column — measured compatibility per model, with probe history and manual
            pinning.
          </li>
        </ul>
        <Note>
          Only enabled models on active connections appear in the chat model picker and <code>/v1/models</code>.
        </Note>
        <h3>Changing access for many models at once</h3>
        <p>
          Select the models, then <strong>Bulk edit → Private</strong>. What you leave in the dialog becomes the access
          for <em>every</em> selected model: the last change is the source of truth. A model that was private to
          Engineering and Finance, applied here with Engineering alone, ends up private to Engineering.
        </p>
        <ul>
          <li>
            Removing an entry revokes it on all selected models; adding one grants it on all of them. There is no
            separate add or remove mode to choose between.
          </li>
          <li>
            An entry marked <em>on N of M</em> currently applies to only part of the selection. Keeping it grants it on
            the whole selection; removing it revokes it everywhere. It is shown so that a replace cannot quietly take
            away access you did not know was there.
          </li>
          <li>
            Applying with nobody selected makes those models usable by Super Admins only. The dialog says so and asks
            again before it does it.
          </li>
          <li>
            Bulk <strong>Public</strong> clears every assignment, which is what makes it the way back: filter by{" "}
            <strong>Private</strong>, select all, Public.
          </li>
        </ul>
        <Note>
          Every access change — one model or many — is written to the security audit with who made it, how many models
          it covered and the audience it set.
        </Note>
        <h3>Where a model&apos;s category comes from</h3>
        <p>
          A model&apos;s kinds (text, image, video, embeddings, …) are the provider&apos;s statement about it, not our
          opinion. Each provider states it differently and Alpharouter reads each in its own words: OpenRouter&apos;s{" "}
          <code>architecture.input_modalities</code> / <code>output_modalities</code>, Google&apos;s{" "}
          <code>supportedGenerationMethods</code>, Azure&apos;s <code>capabilities</code> map, and the{" "}
          <code>modalities</code> object several OpenAI-compatible gateways use.
        </p>
        <p>
          For OpenRouter specifically, the dedicated <code>/images/models</code> and <code>/videos/models</code>{" "}
          catalogs outrank the general one, which advertises media output for models those endpoints do not actually
          serve.
        </p>
        <ul>
          <li>
            A model tagged <strong>Inferred</strong> is one whose provider published no capability metadata at all —
            OpenAI&apos;s <code>/v1/models</code> returns ids and nothing else — so its categories were guessed from the
            model id. That guess is a last resort and never overrules something a provider stated.
          </li>
          <li>
            If a model with no <strong>Inferred</strong> tag sits in the wrong category, the provider&apos;s own catalog
            says so. Re-sync the connection first; if it persists, it is worth reporting rather than working around.
          </li>
        </ul>
        <h3>New models arrive switched off</h3>
        <p>
          A model a provider has just added is not in service until an administrator says so. Providers extend their
          catalogs on their own schedule — OpenRouter gains models most weeks — and a model nobody has looked at has
          unknown cost, unknown behaviour and no owner inside your organization. So a sync inserts it{" "}
          <strong>OFF</strong>, marked <strong>Needs approval</strong>, and no user can select it.
        </p>
        <ul>
          <li>
            Turning it <strong>ON</strong> is the approval — one action, individually or in bulk. Nothing else has to be
            unlocked first.
          </li>
          <li>
            Until then it stays off through everything: a later sync, and disabling and re-enabling the connection.
            That last one is the point of the lock — enabling a connection switches its models back on, and an
            unapproved model must not ride in on that.
          </li>
          <li>
            Models you have already approved are untouched by a sync. Their ON/OFF state is yours and stays that way.
          </li>
          <li>
            Use the <strong>New</strong> filter (<code>1d</code>…<code>30d</code>) to see what has arrived since you
            last looked.
          </li>
        </ul>
        <Note>
          The first sync of a brand-new connection therefore lands the whole catalog — several hundred models on
          OpenRouter — switched off. Filter to what you actually want, select, and use bulk ON. That one-time cost buys
          a catalog where everything selectable was chosen.
        </Note>
        <h3>Code Interpreter compatibility</h3>
        <p>
          Not every text model can complete the Code Interpreter flow: some never emit a <code>```python</code> block,
          and some providers reject the tool-calling schema (for example with <code>MALFORMED_FUNCTION_CALL</code>).
          Alpharouter therefore <em>measures</em> compatibility per Connection + model instead of hardcoding vendor
          names, so newly released models are handled without a code change.
        </p>
        <ul>
          <li>
            <strong>Unknown</strong> — never measured. The model stays selectable so new releases are not lost.
          </li>
          <li>
            <strong>Verified</strong> — a probe or a real chat turn completed the whole flow (Python block → sandbox
            execution → artifact → follow-up answer).
          </li>
          <li>
            <strong>Quarantined</strong> — repeated or hard runtime failures. Hidden from the picker and rejected by the
            API until the quarantine expires and the next probe runs.
          </li>
          <li>
            <strong>Blocked</strong> — a probe proved the flow fails. Re-probed automatically about once a day.
          </li>
        </ul>
        <p>
          A scheduled job probes a small batch of due models every 30 minutes (claimed with row locks so multiple
          workers cannot pay for the same probe twice). Probe cost is recorded as a normal system usage operation.
        </p>
        <p>
          Evidence is weighted by what it actually proves. Transient provider problems (rate limits, timeouts, auth
          errors) and unclassified upstream errors never hide a model on their own — they lower the health score and
          schedule an earlier re-probe, and a model that already passed keeps its verified status. Only repeated
          unclassified failures escalate. Models the provider cannot serve interactively at all (batch-only ids, retired
          ids, no routable provider) are blocked with reason <code>model_unavailable</code> and re-checked weekly instead
          of daily.
        </p>
        <p>
          For OpenRouter Auto Router, Alpharouter derives per-request routing constraints from this registry: verified
          models become the allowed pool and blocked models are excluded. The Auto Router entry itself is never hidden.
          Because the router reports its alias while streaming, the concretely selected model is resolved from the
          provider afterwards, so evidence is credited to the model that actually ran the flow rather than to the alias.
        </p>
        <p>
          Open the Code Interpreter cell to review evidence, run a probe on demand, or pin{" "}
          <strong>Force allow</strong> / <strong>Force block</strong>. Pinning overrides all automatic measurement until
          you switch back to <strong>Automatic</strong>. Because a pin silently outranks every measurement, each change
          is recorded in the same evidence list with the administrator who made it.
        </p>
      </>
    ),
  },
  {
    id: "admin-api-keys",
    title: "API Keys",
    group: "Models & API",
    content: (
      <>
        <h2>API Keys</h2>
        <p>
          Path: <code>/admin/api-keys</code>. Admin-issued <strong>gateway keys</strong> for OpenAI-compatible clients
          (Open WebUI, scripts, IDEs). These are separate from <strong>personal API keys</strong> that employees create in
          Settings → API Key (one per user, debits that user&apos;s monthly budget).
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Key type</th>
              <th>Created on</th>
              <th>Spend debited from</th>
              <th>Typical use</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Gateway API key</td>
              <td>API Keys</td>
              <td>Key credit limit (period pool)</td>
              <td>Integrations, shared service accounts</td>
            </tr>
            <tr>
              <td>User API key</td>
              <td>Users</td>
              <td>That user&apos;s monthly plan budget</td>
              <td>Personal automation for one employee</td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>Key settings</h3>
        <ul>
          <li>
            <strong>Owner</strong> (required) — attribution in logs and Activity; also defines which catalog models the
            key may use through Public/Private ACL. Owner does <em>not</em> mean spend is taken from the owner&apos;s
            personal monthly budget.
          </li>
          <li>
            <strong>Name</strong> — label in admin UI and exports.
          </li>
          <li>
            <strong>Credit limit (USD)</strong> and <strong>reset period</strong> (daily / weekly / monthly). Empty or 0
            = no cap on the key itself.
          </li>
          <li>
            <strong>Expiration</strong> — never, or auto-deactivate after N days.
          </li>
          <li>
            <strong>Allowed connections</strong> — optional multi-select allowlist. When enabled, the key may only call
            models on those connections. When disabled, every active connection is eligible (subject to other rules
            below). If a restricted key loses all of its connections (disabled or deleted), it does <em>not</em> fall
            back to “all connections” — it stops working until you edit the key.
          </li>
          <li>
            <strong>Allowed models</strong> — optional multi-select allowlist by catalog model ID. When enabled, the key
            only sees and may call those models. The picker lists enabled models the owner can access, optionally
            narrowed by the connection allowlist. An empty selection while restriction is on denies all model traffic.
            Allowlist never grants models the owner cannot already access.
          </li>
        </ul>
        <h3>Policy layers (gateway keys)</h3>
        <p>
          For <code>/v1/models</code> and all gateway completion paths, a model must pass <strong>every</strong> enabled
          layer:
        </p>
        <ol>
          <li>Model enabled on an active connection</li>
          <li>Connection allowlist (if restricted)</li>
          <li>Catalog Public/Private ACL evaluated for the key owner</li>
          <li>Model allowlist (if restricted)</li>
          <li>Key active, not expired, and within credit limit</li>
        </ol>
        <h3>Client usage</h3>
        <p>
          The plaintext key is shown once at creation (and can be emailed to the owner). Clients call{" "}
          <code>/v1/*</code> with <code>Authorization: Bearer &lt;key&gt;</code>. See{" "}
          <a href="#platform-api">Platform API (/v1)</a>.
        </p>
        <h3>Table &amp; row actions</h3>
        <ul>
          <li>
            Columns include Connections and Models summaries (<strong>All</strong>, <strong>None</strong>, or named
            entries).
          </li>
          <li>
            <strong>Edit</strong> — change settings; header shortcuts to Activity and Logs.
          </li>
          <li>
            <strong>Activity</strong> — <code>/admin/api-keys/&lt;id&gt;/activity</code> (scoped Dashboard).
          </li>
          <li>
            <strong>Logs</strong> — <code>/admin/api-keys/&lt;id&gt;/logs</code> (scoped API Logs).
          </li>
          <li>Enable / disable, delete, bulk actions, change log on the Activity page footer.</li>
        </ul>
        <Warn>
          Restricted keys with an empty connection or model selection are intentionally unusable until an administrator
          adds at least one entry or turns restriction off.
        </Warn>
      </>
    ),
  },

  // ── Chat experience ───────────────────────────────────────────────────────
  {
    id: "admin-chat-tools",
    title: "Chat Tools",
    group: "Chat experience",
    content: (
      <>
        <h2>Chat Tools</h2>
        <p>
          Path: <code>/admin/chat-tools</code>.           Each tool the chat composer can offer — web search, web fetch, image,
          video and speech generation, voice messages, Code Interpreter, Private Mode — and the browser extension and
          its agent (see <a href="#admin-browser-extension">Browser extension</a>), the Windows desktop app (see{" "}
          <a href="#admin-desktop-app">Desktop app</a>), and who in the organization may use each.
        </p>
        <h3>How access is decided</h3>
        <ul>
          <li>
            A tool is <strong>open</strong> until somebody restricts it. Nothing changes for anybody on upgrade.
          </li>
          <li>
            Restrict one and it becomes available only to the users, groups, departments and roles granted it — the
            same editor, and the same rules, as an Agent or a Knowledge Base.
          </li>
          <li>
            A <strong>denial always wins</strong> over a grant, so the common case — leave it open, take it away from
            one person or one group — is a single deny on an open tool.
          </li>
          <li>
            There is no implicit exception for Super Admin. An administrator who wants a restricted tool grants it to
            their own role, which leaves a record of the decision.
          </li>
        </ul>
        <h3>Where it is enforced</h3>
        <p>
          On the server, not in the menu. A restricted tool is left out of the composer&apos;s menu and switched off
          if a saved chat still has it on, but the refusal itself happens where the request arrives: inside the chat
          turn for web search, web fetch, Code Interpreter and Private Mode — which covers the OpenAI-compatible
          Gateway, where an API key is judged by the account that owns it — and at their own endpoints for image,
          video and speech generation and voice messages. A turn that asks for a tool it has not been given is
          refused with <code>403</code> and a message naming the tool.
        </p>
        <p>
          <strong>Exchange Mail</strong> (<code>exchange_mail</code>) is the exception: it decides who may connect their
          Exchange mailbox, it is edited from the Access tab of <a href="#admin-exchange-ews">Exchange EWS</a> as well,
          and a chat that asks for mail without it simply goes without mail — it is never refused for it.
        </p>
        <Note>
          Agents are out of scope: an Agent&apos;s tools come from its own configuration, not from the composer, and
          are governed in <a href="#agents-knowledge-overview">Agents &amp; Knowledge</a>.
        </Note>
        <h3>Voice messages and the recording</h3>
        <p>
          A voice message is transcribed and then discarded: the audio is held in memory for the length of the request,
          screened, sent to the transcription model, and never written to Media or counted against the user&apos;s
          quota. Earlier releases stored every dictation as an <code>audio</code> asset; those files remain in each
          user&apos;s Media until the user deletes them or the Media retention window removes them. What the
          transcription provider retains is governed by that provider&apos;s own policy, not by this platform.
        </p>
        <h3>Adding a tool</h3>
        <p>
          The page lists what the server registry holds. A tool registered in the platform appears here with access
          control already working — no upgrade step, no new permission and no database change. That is why the page
          may show a tool this guide does not describe.
        </p>
        <h3>What is recorded</h3>
        <p>
          Every save is written to the administrative audit trail with the policy before and after, under the action{" "}
          <code>chat_tool_access_changed</code>, and is visible in{" "}
          <a href="#admin-activity-logs">Admin Logs</a>.
        </p>
      </>
    ),
  },
  {
    id: "admin-browser-extension",
    title: "Browser extension",
    group: "Chat experience",
    content: (
      <>
        <h2>Browser extension</h2>
        <p>
          The Alpharouter extension for Chrome and Edge puts chat in the browser&apos;s side panel, lets people ask
          about the pages they are on, and — for the people you allow — runs a browser agent that clicks and types
          in their tabs. Each installation hands out its own copy, signed with its own key, and a copy works only
          with the server it came from.
        </p>
        <h3>Who may use it</h3>
        <p>
          Two entries in <a href="#admin-chat-tools">Chat Tools</a> decide, with the usual editor and rules:
        </p>
        <ul>
          <li>
            <strong>Browser Extension</strong> — downloading it, connecting a browser, and every call a connected
            browser makes. Open by default, like the other tools. Restricting it for someone keeps their browser
            connected but refuses its calls until access comes back.
          </li>
          <li>
            <strong>Browser Agent</strong> — the agent. <strong>Nobody has it</strong> until you grant it, and it
            means nothing without the first.
          </li>
          <li>
            <strong>Browser Control</strong> — full control: a real mouse and keyboard, and screenshots (below).{" "}
            <strong>Nobody has it</strong> until you grant it; it needs Browser Agent and the Full control setting.
          </li>
        </ul>
        <p>
          <a href="#admin-feature-access">Feature Access</a> has a <strong>Browser extension</strong> section too, set
          by user, group or department like Chat or Projects. Closed for someone, it refuses the extension the same way
          as the Browser Extension entry, on top of it.
        </p>
        <h3>Right now</h3>
        <p>
          Path: <code>/admin/browser-extension</code>, under <strong>Chat experience</strong>. The page opens on six
          tiles — whether the extension is on, whether full control is on, how many browsers are connected (and how
          many of those run an older package), how many agent runs there have been today, how many actions were
          refused today, and which package version this server hands out. The tiles read the same rows as Admin Logs,
          so they answer &ldquo;is anything happening right now&rdquo; without a search.
        </p>
        <p>Two operations sit beneath them, for when the answer is not the one you wanted:</p>
        <ul>
          <li>
            <strong>Stop all agent runs now</strong> — every run under way ends at its next step, and the person is
            told their administrator stopped it. It records a moment, not a switch: a run started after it is
            unaffected, and there is nothing to turn back on. Audited as <code>extension_runs_stopped</code>.
          </li>
          <li>
            <strong>Disconnect all browsers</strong> — every connected browser is signed out. People connect again
            from the extension&apos;s side panel, so use it when tokens may have gone astray rather than to pause the
            extension (the on/off setting below is the pause). Audited as <code>extension_disconnected_all</code>.
          </li>
        </ul>
        <p>
          Both need write access to Chat Tools; a read-only administrator sees the tiles without the buttons.
        </p>
        <h3>Settings</h3>
        <p>
          The rest of the same page. Every save is audited as <code>extension_settings_updated</code>.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>What it decides</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Site access</td>
              <td>
                <strong>Per site</strong> (the browser asks the person the first time a site is used) or{" "}
                <strong>All sites</strong> (granted at install, which a Group Policy install does silently). It
                changes the extension&apos;s permissions, so it gives the package a new version, and policy-installed
                copies update to it.
              </td>
            </tr>
            <tr>
              <td>Allowed and blocked sites</td>
              <td>
                Host patterns: <code>example.com</code>, or <code>*.example.com</code> for the domain and its
                subdomains. Blocked always wins; a non-empty allow list shuts out every other site except this
                server. The agent never works on any address of this server&apos;s host, on any port - the browser
                sends the session cookie to all of them. The extension checks the rules before it reads or does
                anything, and the server checks every page a request declares again.
              </td>
            </tr>
            <tr>
              <td>Models that may receive page content</td>
              <td>None selected: any model the person may use.</td>
            </tr>
            <tr>
              <td>Models the agent may use</td>
              <td>
                None selected: the models that passed the <em>browser_control</em> probe (below), and any model
                while none has. The agent sends what it reads on pages to its model, so its model must also be
                allowed page content: the two lists together decide. The panel&apos;s Agent tab lists only these,
                and the server refuses a step for another model (<code>agent_model_not_allowed</code>).{" "}
                <strong>Auto Router</strong> is never the agent&apos;s, whatever the lists say: it would pick
                another model at each step, one that may not read images or call tools.{" "}
                <strong>Recommended agent model</strong> (one of these) is chosen for people in the Agent tab and
                marked <em>(recommended)</em>; with none set, the model that did best in the probe.
              </td>
            </tr>
            <tr>
              <td>Most steps per task</td>
              <td>5 to 100 (default 25): one step is one model call.</td>
            </tr>
            <tr>
              <td>Auto mode and review model</td>
              <td>
                Auto mode lets the agent act on allowed sites without asking; the review model checks each action
                against the person&apos;s task and asks them whenever it is not sure. Sensitive actions always ask:
                sending, deleting, Enter in a message box, a control with no name, another site, and a site a page
                moved the tab to by itself (even reading it). An action too long for the review model to see whole
                goes to the person too. The review model must be one of the page-content models when that list is
                set. Reviews are billed to the person. A reasoning model works as a reviewer: it gets room to think
                (1,024 tokens) and 15 seconds to answer, and an allow is remembered for the same action on the same
                site for the rest of the run (a <em>Next</em> pressed page after page is reviewed once). Under full
                control the panel sends a crop of the page around the target only to a review model that reads
                images.
              </td>
            </tr>
            <tr>
              <td>Full control</td>
              <td>
                Off by default. On, the agent may drive the page with a real mouse and keyboard through Chrome&apos;s
                debugger, and see it in screenshots - for people who also have Browser Control and choose a model
                that reads images. It adds the <code>debugger</code> permission to the package (Chrome does not
                allow that one as optional), so the package gets a new version and people load it again; Chrome
                shows its &quot;started debugging this browser&quot; bar while the agent runs. A click is judged by
                what is under the point and typing by the focused field, with the same rules and approvals as
                every other action. Screenshots go only to the model, at most four per step as inline images, and
                are never stored; the page-content model list covers them. The agent falls back to ordinary
                actions, and says so, if Chrome refuses the attach - an <code>ExtensionSettings</code> policy with{" "}
                <code>runtime_blocked_hosts</code> for this extension (Chrome 155+), <code>DisableScreenshots</code>,
                or a data-loss-prevention screenshot rule.
              </td>
            </tr>
            <tr>
              <td>Always on, not settings</td>
              <td>
                What a person sees of a run is fixed, so that no configuration can make the agent work unseen: the
                banner with Stop on every page it works on; under full control, the cursor that moves to each
                target, the coloured border (cyan working, amber waiting for the person, grey paused, red on an
                error) and Chrome&apos;s debugging bar; the coloured dot on the toolbar button for the length of a
                run; and the <strong>take-over pause</strong> - a click, key or scroll of the person&apos;s own on
                the page holds the run until they press Resume, on the banner or in the panel, and the agent
                judges the page afresh before it goes on. The tab a run works in, the person&apos;s own included,
                joins the <strong>Alpharouter</strong> tab group and carries the coloured border from the first step,
                in every mode, and both are put back when the run ends. Also fixed, so that no page or model can hang a run:
                a page gets 15 seconds to answer each call (then the agent is told it did not answer); a model
                step is dropped after 90 seconds without a byte (and tried once more), or 4 minutes in all; the
                page&apos;s own dialogs are answered as they open (see <em>Always ask before</em>); and Stop ends
                a run at once, whatever it waits on. The banner is a small pill at the top centre that takes a
                click only on its own Stop and Resume, and is left out of screenshots.
              </td>
            </tr>
            <tr>
              <td>People may trust a site for the agent</td>
              <td>
                On by default. A person may choose <strong>Always allow on</strong> <em>site</em> on an approval card
                for an ordinary action: the agent&apos;s ordinary actions on that site then go ahead in their runs
                without a card or a review, until they remove it. It never covers what always asks or what is refused,
                and the list stays in their browser. Off, nobody&apos;s trusted sites count and the button is gone.
                Separately, every card about sending a form, a download, an upload or a page&apos;s question offers{" "}
                <em>for this run</em> on that site (never for sending a message or deleting); step events record
                these as <code>user_run</code> and <code>user_trusted</code>.
              </td>
            </tr>
            <tr>
              <td>Extension on for the organization</td>
              <td>
                On by default. Off stops the extension for everyone at once and refuses new connections, whatever the
                Chat Tools grants say — a single switch for a pause or an incident.
              </td>
            </tr>
            <tr>
              <td>Read-only sites</td>
              <td>
                The agent reads these and never acts on them: it may look, scroll and screenshot, but every click,
                keystroke and form is refused. For a dashboard or a record system people should not have changed for
                them.
              </td>
            </tr>
            <tr>
              <td>Protected sites</td>
              <td>
                The agent never acts here at all, and the refusal says so. For payment gateways and banks (e.g.{" "}
                <code>*.shaparak.ir</code>) — anything that must stay the person&apos;s own. Reading is still allowed;
                acting, and sending a form to one of these, is not.
              </td>
            </tr>
            <tr>
              <td>Data location (full control)</td>
              <td>
                <strong>Internal sites</strong> are the organization&apos;s own (e.g. <code>*.corp.example</code>).
                Their pages and screenshots go only to models <em>inside the organization</em>: the{" "}
                <strong>models that may see internal sites</strong>, plus every model on a{" "}
                <strong>connection inside the organization</strong> (a tick per connection; one whose address is
                private — 10.x, 172.16–31.x, 192.168.x, localhost, a single-word intranet name — is marked as looking
                internal, for you to confirm). With neither set, any model. <strong>Models that may see
                screenshots</strong> limits which models get an image of any site at all; a model not on it works
                from the page&apos;s text and references. <strong>Screenshots of other sites may go to models
                outside the organization</strong>, on by default: off, every screenshot stays with the models inside.
                The extension enforces all of this, and the server re-checks each agent step it is sent — the sites
                its page content names and whether it carries screenshots — and refuses what the rules do not allow
                (<code>internal_site_not_allowed</code>, <code>screenshots_not_allowed</code>).
              </td>
            </tr>
            <tr>
              <td>The browser_control probe</td>
              <td>
                Before a model is trusted with screenshots, <strong>Run probe</strong> beside it shows the model
                three made-up pages — three look-alike buttons each, placed differently every time — and asks it,
                with the agent&apos;s own <code>computer</code> tool, to click the one labelled <em>Continue</em>. A
                trial passes when the click lands inside that button; the probe passes with two of three, and only
                if the model answered every trial with a tool call at all. A model that reads no images is not
                asked. The result (<code>POST /api/admin/extension/probe/model::&lt;id&gt;</code>) is kept per model
                and shown in the table; each run costs three small vision calls, billed to the administrator, and is
                recorded as <code>extension_model_probed</code>. The table lists the agent&apos;s models first
                (marked <em>Agent</em>), then those that passed, failed and were never probed, and shows ten until{" "}
                <strong>Show all</strong>; a search box and the <em>All / Passed / Failed / Not probed</em> filter,
                with their counts, narrow a long list.
              </td>
            </tr>
            <tr>
              <td>Modes and limits per run</td>
              <td>
                <strong>Plan mode</strong> can be turned off (Ask is always offered; Auto is its own switch above), and
                the <strong>default mode</strong> is what a run starts in unless the person chose another that is
                on — Plan by default; changing it overrides the choice people saved before.{" "}
                <strong>Agent reasoning</strong> (provider default): <em>Low</em> or <em>Medium</em> asks a model that
                reasons to think less at each step — quicker, cheaper steps; models that do not reason are unaffected.
                Low suits most browsing tasks. <strong>Most minutes per task</strong> (20): a run past it ends before its next
                step, and the server refuses a step of a run that is two minutes past it (<code>run_too_long</code>).{" "}
                <strong>Most tabs per task</strong> (10): the agent is told when it cannot open another.{" "}
                <strong>Runs per person per day</strong> (empty: no limit): counted from the runs in Admin Logs by
                UTC day; past it, no step is served (<code>daily_runs_reached</code>) until the next day. Screenshots:
                the <strong>longest side</strong> (1280 px, 800–1600) and how many of the latest are{" "}
                <strong>kept</strong> in the conversation (3, 1–4: a step carries at most four images); the rest are
                replaced by a note, so a long run stays affordable, and the latest full screenshot is always kept,
                however many zooms came after it. <strong>A screenshot after every change</strong> (on): under full
                control, each step that clicked, typed, pressed a key, dragged, scrolled or went to a page ends with
                a fresh screenshot, taken like any other (never of a site the person has not allowed, never where
                the rules keep screenshots from a model), so the model sees what its actions did; turn it off to
                send fewer images.
              </td>
            </tr>
            <tr>
              <td>Package</td>
              <td>
                <strong>Require the newest package for the agent</strong> (off): on, a browser that reports an older
                package than this server hands out — or none — gets no agent step (<code>package_outdated</code>)
                until the person loads the new package; chat and page questions still work. <strong>Minimum browser
                version</strong> (116, the extension&apos;s own): raising it puts the number in the package&apos;s
                manifest, so an older Chrome or Edge will not load it; like every change to the package, it releases
                a new version.
              </td>
            </tr>
            <tr>
              <td>Privacy and audit</td>
              <td>
                <strong>Save finished runs to the person&apos;s chat history</strong> (on): the extension sends the
                task, how the run ended, its summary and the step list as the panel showed them to{" "}
                <code>POST /api/extension/runs</code>, which takes nothing else, and the server makes a chat of two
                messages (its <code>tools</code> field says <code>browser_agent</code>); page text, screenshots and
                what was typed have no field to arrive in. <strong>People may mark a run private</strong> (on): with
                Private Mode, the panel offers a <em>Private run</em> tick, and such a run is never sent; its steps
                still reach Admin Logs. Fixed: screenshots, page
                text, what the agent typed and code are never stored anywhere, and Admin Logs holds the site as a
                host, never a page&apos;s full address. How long the rows stay is the retention policy&apos;s.
              </td>
            </tr>
            <tr>
              <td>Always ask before</td>
              <td>
                Seven cases, each on by default, that you can relax so the agent does them as ordinary actions (in
                Auto mode, still checked by the reviewer): sending messages and emails, submitting forms, deleting,
                going to another site, downloads, uploads, and the page&apos;s confirm/prompt dialogs. What is{" "}
                <em>fixed</em> and cannot be relaxed: payments and trades, creating accounts, deleting for good,
                downloading a program, identity and card fields, giving a program access to an account (OAuth consent),
                changing what keeps an account safe, typing personal details, and CAPTCHAs — these always ask or are
                refused. So do a card number, a bank account number (IBAN or Sheba) or a national ID in the text the
                agent would type, into any field (refused), a short number typed where the page asks for a code, an{" "}
                <em>Upgrade</em>, <em>Subscribe</em> or <em>Start free trial</em> button, and a one-letter key
                outside a text field, which sites use as shortcuts (these ask). Labels are read as a whole, in
                English and Persian, so a <em>Sign in | Register</em> link or a bare <em>لغو</em> is an ordinary
                click. Text on a page that reads like instructions to the agent also forces the next change to ask.
                In Ask mode, the card for an ordinary action offers <strong>Allow on</strong> <em>site</em>{" "}
                <strong>for this run</strong>: the rest of that run does such actions on that site without asking.
                It never covers what always asks or what is fixed, and it ends with the run.
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>Handing it out</h3>
        <ul>
          <li>
            People download it from <strong>Settings → Extension</strong>, which shows the install steps.
          </li>
          <li>
            <strong>
              <code>FRONTEND_URL</code> must be the address people use for this server
            </strong>
            : every copy talks to it, and the update address is built from it. The download is refused while it is
            a loopback address and the request comes from elsewhere.
          </li>
          <li>
            <strong>Group Policy.</strong> Settings → Extension shows IT the extension ID, the update URL and the
            policy value <code>&lt;id&gt;;&lt;update URL&gt;</code> for <code>ExtensionInstallForcelist</code>{" "}
            (Chrome: Google Chrome → Extensions; Edge: Microsoft Edge → Extensions). Browsers then install it from{" "}
            <code>/extension/update.xml</code> and <code>/extension/alpharouter.crx</code> and keep it current.
            Those two addresses are public on purpose — the browsers&apos; updaters have no session — and carry
            nothing secret. Serve them over HTTPS.
          </li>
        </ul>
        <h3>The signing key</h3>
        <p>
          The key is created once, the first time it is needed, and kept in the database encrypted with{" "}
          <code>DATA_ENCRYPTION_KEY</code>; database backups carry it. The extension&apos;s ID comes from it, so it
          must never change: a new key would be a new extension, and every copy already installed would stop being
          this server&apos;s.
        </p>
        <Warn>
          If <code>DATA_ENCRYPTION_KEY</code> changes, the card shows the key as unreadable and nothing is handed
          out. Put the previous <code>DATA_ENCRYPTION_KEY</code> back. Do not delete the stored key to make a new
          one.
        </Warn>
        <h3>Connections</h3>
        <ul>
          <li>
            A browser connects through a consent page in the person&apos;s own session. Its tokens are random,
            stored only as hashes, and good only for the extension&apos;s own calls: chat, the person&apos;s chat
            history and its own endpoints, never settings, keys or administration.
          </li>
          <li>
            The access token lasts an hour; the refresh token rotates on use, and reusing an old one ends the
            connection (<code>extension_session_revoked</code>). A connection unused for 30 days ends, and none lasts
            beyond 180 days.
          </li>
          <li>
            Signing out, a forced sign-out and a deleted account end every connection of the account. People see
            and disconnect their browsers in Settings → Extension. Connecting and disconnecting are audited (
            <code>extension_connected</code>, <code>extension_disconnected</code>).
          </li>
        </ul>
        <h3>What the server enforces</h3>
        <ul>
          <li>
            A question that carries pages declares each site: the site rules and the page-content list are checked
            on the model as the turn will resolve it, before anything is spent. Such a turn — and any later turn of
            the same chat — gets no memory, work profile or project context, and nothing is learned from it.
          </li>
          <li>
            An agent step is a chat completion with the agent&apos;s tools, accepted only from a connected browser
            whose owner has Browser Agent, only for a model both lists allow (never Auto Router), never together
            with an Agent Studio agent, chat tools, Code Interpreter or a saved chat, and never saved to history.
            Its tool calls are billed as output.
          </li>
          <li>
            A step&apos;s instructions and tools are marked for the provider&apos;s prompt cache (a long run pays
            for them once), and a step is never kept in the response cache, since it carries what the agent
            types. A model that thinks before its first token gets an SSE keep-alive comment every 15 seconds, so
            no proxy closes the quiet connection. When the provider refuses a streamed step before any of it reached
            the browser, it is asked once more whole; if it refuses again, the panel shows the provider&apos;s own reason (no endpoint for tools or
            images, a context that is too long) rather than a generic error.
          </li>
          <li>
            Limits: the generation limit per person (<code>GENERATION_RATE_LIMIT_PER_MIN</code>, 60 a minute by
            default — the agent waits and tries again), and 120 event reports and 60 reviews a minute per connected
            browser. Connecting and refreshing: 10 refreshes a minute per browser; from one address, failures past
            60 a minute are answered 429 (valid requests still go through), and nothing past 1,200 requests a
            minute is served.
          </li>
        </ul>
        <h3>What the model is told</h3>
        <ul>
          <li>
            Where the run starts: the tab&apos;s title and address, and how much of the page the window shows.
          </li>
          <li>
            After each action: what it hit, where the keyboard is now and what that field holds (never a password,
            card or code field&apos;s), the page it went to, what the page announced in its alerts and dialogs, and
            how far a list scrolled. The page&apos;s words go inside the run&apos;s page tags, as data; the
            agent&apos;s own notes (what was done, why something was refused, what to do next) stay outside them.
          </li>
          <li>
            The outline (<code>read_page</code>) puts an open dialog first, then the part of the page the keyboard
            is in, then what is in the window, then the rest, with each element&apos;s state (focused, expanded,
            selected, invalid, required); a long page comes in parts. <code>find</code> gives the best matches first.
          </li>
          <li>
            A reference that names something else by the time it is used is not acted on — unless exactly one
            element is still what it named, and then the action goes there and says so. When one action of a step
            does not go through, the rest of that step is skipped. Keys are read the same way by the rules and the
            keyboard, whatever the model calls them (<em>Return</em>, <em>Page_Down</em>, <em>super</em>).
          </li>
        </ul>
        <h3>What is recorded</h3>
        <p>
          <a href="#admin-activity-logs">Admin Logs</a> has a <strong>Browser extension</strong> trail:
        </p>
        <ul>
          <li>
            <code>page_context</code> — pages shared with a model, one row per site: who, from which browser, how
            much text, how many screenshots, which model, and whether the chat was private. Never the text.
          </li>
          <li>
            <code>agent_step</code> — each action of the agent: the tool, the site, how it ended (<code>ok</code>,{" "}
            <code>blocked</code> by the rules, <code>denied</code> by the person, <code>error</code>,{" "}
            <code>skipped</code>), who approved it (<code>user</code> on its card, <code>user_site</code> when the
            person allowed such actions on the site for the run, <code>review</code> or <code>not_needed</code>), the
            element&apos;s role and label, and for typing the number of characters.
            Never what was typed.
          </li>
          <li>
            <code>agent_task</code> — each run: how it ended (<code>done</code>, <code>stopped</code>,{" "}
            <code>max_steps</code>, <code>max_minutes</code>, <code>errors</code> for three failed actions in a row
            or five refused ones (a refusal is the rules at work, not a failure, so it does not count toward the
            three),{" "}
            <code>no_action</code> when the model answered twice in a row without acting, <code>failed</code>), how
            many steps, the model and how long it took.
          </li>
        </ul>
        <p>
          The trail follows the audit retention windows (<a href="#admin-retention">Retention Policy</a>): details
          are blanked first, rows removed later. Chat turns from the extension appear in{" "}
          <a href="#admin-logs">API Logs</a> as <strong>Alpharouter Extension</strong>.
        </p>
        <h3>Known limits</h3>
        <ul>
          <li>
            Without full control the agent acts through the page&apos;s own events: it does the browser&apos;s part
            (Tab moves the focus, Enter sends a form through its button, typing goes in at the caret and is read
            back), but sites that accept only trusted input may still not react. With full control, clicks, typing
            and keys by reference use the real mouse and keyboard too.
          </li>
          <li>
            It reads frames of the page&apos;s own site and closed shadow roots; a frame from another site stays
            closed to it, as the rules cannot judge what is inside.
          </li>
          <li>The agent runs in the side panel: closing the panel ends the run.</li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-desktop-app",
    title: "Desktop app",
    group: "Chat experience",
    content: (
      <>
        <h2>Windows desktop app</h2>
        <p>
          Path: <code>/admin/desktop-agent</code>, under <strong>Chat experience</strong>. The Windows client is a
          separate install (Tauri) that loads your Alpharouter server in a simplified shell: <strong>Chat</strong> and{" "}
          <strong>Call</strong> in the side navigation, no full web admin panel inside the app, and a first-run wizard
          for server URL plus a local folder where code blocks can be saved. Each installation connects with its own
          session; people manage connected PCs from <strong>Settings → Desktop</strong> in the web UI.
        </p>
        <h3>Who may use it</h3>
        <p>
          Three entries in <a href="#admin-chat-tools">Chat Tools</a>, with the usual access editor:
        </p>
        <ul>
          <li>
            <strong>Desktop app</strong> — sign in through the Windows client and use Chat / Call. Open by default.
          </li>
          <li>
            <strong>Desktop agent</strong> — automated actions on the person&apos;s PC from the desktop agent. Nobody has
            it until you grant it, and it requires Desktop app.
          </li>
          <li>
            <strong>Desktop control</strong> — full mouse, keyboard and screen control from the desktop agent. Nobody has
            it until you grant it; it requires Desktop agent and the <strong>Full control</strong> setting below.
          </li>
        </ul>
        <h3>Settings on this page</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>What it decides</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Enable desktop app</td>
              <td>Master switch: when off, new connections are refused.</td>
            </tr>
            <tr>
              <td>Full control</td>
              <td>Whether Desktop control is technically allowed for users you grant it to.</td>
            </tr>
            <tr>
              <td>Workspace roots</td>
              <td>Allowed base directories on the PC for agent file access (when the agent is in use).</td>
            </tr>
            <tr>
              <td>Agent limits</td>
              <td>Default mode, max steps, max minutes, models, screenshot behaviour, and minimum app version.</td>
            </tr>
          </tbody>
        </DocsTable>
        <p>
          <strong>Disconnect all desktops</strong> signs every connected Windows installation out until people connect
          again — use it when tokens may have leaked, not as a pause (use Chat Tools for access).
        </p>
        <h3>What end users see</h3>
        <ul>
          <li>
            <strong>Chat</strong> — the same server-side chat as the web, with voice-to-text in the composer and a{" "}
            <strong>Save</strong> action on code blocks that writes into the workspace folder they chose at setup.
          </li>
          <li>
            <strong>Call</strong> — a dedicated voice conversation page: listen → model reply → spoken answer in the
            language detected from the person&apos;s speech, with mute mic, mute speaker and end-call controls. They may{" "}
            <strong>Summarize to chat</strong> when finished to post a bullet summary into Chat.
          </li>
          <li>
            <strong>Settings → Desktop</strong> (in the app) — change server URL or workspace folder without reinstalling.
          </li>
          <li>
            The <strong>☰</strong> button above the chat history opens the flyout menu (Chat / Call). Administration
            stays in the browser for accounts that have it.
          </li>
        </ul>
        <Note>
          Persian and other voices depend on the speech voices installed on Windows. If spoken replies are wrong or
          silent, install the matching language pack / speech voice on the PC.
        </Note>
      </>
    ),
  },
  {
    id: "admin-code-interpreter",
    title: "Code Interpreter",
    group: "Chat experience",
    content: (
      <>
        <h2>Code Interpreter</h2>
        <p>
          Path: <code>/admin/code-interpreter</code>. Everything that governs code execution: whether it runs at all,
          how much runs at once, and what a turn may carry into the sandbox. Live utilisation and the refusal history
          are on <a href="#admin-operations">Operations</a>; per-model compatibility is on{" "}
          <a href="#admin-models">Models</a>.
        </p>
        <Note>
          These settings were previously split — concurrency on Operations, workspace limits on Storage Management,
          and the deployment ceilings nowhere — under two different menu permissions. They are one feature and are
          now edited in one place, under the <code>chat_tools</code> menu permission that also covers{" "}
          <a href="#admin-chat-tools">Chat Tools</a>. The two workspace fields remain on{" "}
          <a href="#admin-storage-management">Storage Management</a> beside the other transfer ceilings; both write the
          same setting.
        </Note>
        <h3>Availability</h3>
        <p>
          The off switch refuses new turns for everyone with <code>503</code> and a message that says an
          administrator turned it off — not the <code>429</code> &ldquo;busy&rdquo; a full queue produces, because
          waiting does not help. Turns already running keep their leases and finish: stopping admission is the
          incident response, killing work in flight would be a second incident. The switch is stored in the database,
          so a restart cannot quietly turn it back on, and both directions are recorded in{" "}
          <a href="#admin-activity-logs">Admin Logs</a> under their own action names.
        </p>
        <h3>Concurrency</h3>
        <ul>
          <li>
            <strong>Concurrent turns</strong> — the operational ceiling, clamped by{" "}
            <code>CODE_INTERPRETER_CAPACITY_GLOBAL_MAX</code>. Requests above it are refused at once with{" "}
            <code>429</code> and the Retry-After below. There is no queue.
          </li>
          <li>
            <strong>Per user / API key</strong> — how many turns one subject may hold, so a single caller cannot take
            the whole fleet.
          </li>
          <li>
            <strong>Retry-After</strong> — the number of seconds the refusal asks the client to wait.
          </li>
        </ul>
        <Warn>
          The broker enforces a second ceiling of its own (<code>SANDBOX_MAX_CONCURRENT</code>, fixed at deploy) and
          the smaller of the two decides. When they differ the page says which is binding and raising the other
          changes nothing. See <a href="#requirements">Sizing the Code Interpreter fleet</a>.
        </Warn>
        <h3>Workspace</h3>
        <p>
          How many files a turn may carry into the sandbox and their total size. Files come from the whole
          conversation turn, not one message. The broker applies its own much higher hard caps
          (<code>SANDBOX_HARD_MAX_WORKSPACE_*</code>) as a DoS guard; these are the product limits.
        </p>
        <p>
          Two kinds of file reach the working directory. Documents the platform could read (PDF, Office, CSV, plain
          text and anything else whose bytes were text) arrive as their <em>extracted text</em> under the original
          name, as before. Attachments with no text to extract — a <code>.psd</code>, a <code>.sqlite</code>, a
          <code>.parquet</code>, any format the operator has allowed that the platform cannot parse — arrive as their
          <em>original bytes</em>, listed to the model as <code>(binary)</code> with a reminder to open them in{" "}
          <code>&apos;rb&apos;</code> mode. The bytes are read from Media at the start of the turn, only for assets
          the requesting user owns or may download through project membership; someone else&apos;s attachment in a
          shared history is not copied. A binary that would break the per-file, total or count limit is left out
          with a line in the inventory saying so, rather than failing the turn. Turns made through the OpenAI-compatible
          gateway with an API key carry text files only.
        </p>
        <Note>
          The binary channel (<code>files_b64</code>) is carried by the sandbox runner and the broker as well as the
          application, so all three images must be from the same release. The default <code>upgrade.sh</code> rebuilds
          them; do not upgrade this release with <code>--skip-build</code>, and registry deployments need the new
          sandbox and sandbox-broker images published. An old broker refuses the new field with a 422 that the chat
          reports as &ldquo;sandbox rejected the workspace payload&rdquo;.
        </Note>
        <h3>Set at deploy</h3>
        <p>
          The last table lists the values this page cannot change, each with the environment variable that sets it —
          the hard concurrency ceiling, the lease TTL and heartbeat, the execution timeout, and the broker&apos;s own
          concurrency. Change them in <code>.env</code> and redeploy.
        </p>
        <Note>
          <code>CODE_SANDBOX_TIMEOUT_SECONDS</code> is the wall-clock limit for one execution. It now travels with
          the job to the broker, which clamps it to <code>SANDBOX_HARD_MAX_EXECUTION_SECONDS</code>. Before that it
          only shaped the client&apos;s polling deadline while the real kill sat at a fixed 30 seconds, so raising it
          appeared to do nothing.
        </Note>
        <h3>What is recorded</h3>
        <p>
          Every change on this page is written to the administrative audit trail with the values before and after:
          the concurrency limits, the workspace limits, and the off switch. Pinning a model&apos;s compatibility on{" "}
          <a href="#admin-models">Models</a> is recorded too.
        </p>
      </>
    ),
  },
  {
    id: "admin-feature-access",
    title: "Feature Access",
    group: "Chat experience",
    content: (
      <>
        <h2>Feature Access</h2>
        <p>
          Path: <code>/admin/feature-access</code>. Who may use the web <strong>Chat</strong>,{" "}
          <strong>Projects</strong>, <strong>Create projects</strong>, <strong>personal API keys</strong> and the{" "}
          <strong>Browser extension</strong>, set for a user, a group or a department the way a plan is assigned.
          Every section is open to everyone until a rule closes it. The one change on upgrade: people whose Chat is
          already closed can no longer create projects, and the chat of a project that is theirs alone closes too
          (see below).
        </p>
        <h3>Rules and how they combine</h3>
        <ul>
          <li>
            <strong>Deny</strong> turns a section off for a user, a group or a department. A department matches each
            user&apos;s Department field whatever its case or spacing.
          </li>
          <li>
            <strong>Allow</strong> exists for one person only: it gives a section back to someone inside a denied group
            or department. A group or department allow would change nothing, since a section is open unless a rule
            closes it, so the page does not offer one.
          </li>
          <li>
            A rule on the <strong>person</strong> beats their groups and department. Among groups and departments a{" "}
            <strong>deny wins</strong>.
          </li>
          <li>
            <strong>Administrators</strong> — anyone with an admin-panel role — always have every section, whatever
            the rules say.
          </li>
          <li>One rule per section and subject: saving again for the same subject changes its access and note.</li>
        </ul>
        <p>
          <strong>Check a user</strong> at the bottom of the page shows what one person gets and which rule decided
          it.
        </p>
        <h3>What turning a section off does</h3>
        <ul>
          <li>
            <strong>Chat off</strong>: the Chat menu goes, the person starts in Projects (or Media), and the personal
            chat list, its folders and chats are refused by the server with <code>403</code> and the code{" "}
            <code>feature_not_enabled</code>. Their <strong>project chats keep working</strong> in projects with other
            members: a chat in a project follows Projects. Memory, chat summaries and the recall index stop learning
            from their personal chats until Chat is given back; what was already learned stays.
          </li>
          <li>
            Chat off also closes <strong>Create projects</strong> for that person (unless they have an Allow of their
            own on Create projects), and the <strong>chat of a project that is theirs alone</strong> — one where they
            are Primary Owner and nobody else is a member. Otherwise a project of their own would be a personal chat
            by another name. In such a project the Chats tab says chat is closed; rooms, resources, media, members and
            settings keep working, and chat opens again as soon as a second member joins. Pending invitations do not
            count.
          </li>
          <li>
            <strong>Create projects off</strong>: the <em>New project</em> button goes and the Projects page says
            creating isn&apos;t enabled; creating a project is refused with <code>403</code>. Everything else is
            unchanged — the projects they are in, invitations, leaving, archiving and restoring. Create projects is
            also closed whenever Projects is, and whenever Chat is unless the person has their own Allow on it; Check a
            user says which.
          </li>
          <li>
            <strong>Projects off</strong>: the Projects menu goes and every project route is refused, project chats
            included — also for projects the person is already a member of. Their personal chat is unaffected.
          </li>
          <li>
            <strong>API keys off</strong>: the person cannot make a personal API key in Settings, and the personal
            keys they already have are refused at the gateway (<code>/v1/...</code>) with <code>403</code> and{" "}
            <code>feature_not_enabled</code>. The keys are <strong>kept, not revoked</strong>: they work again when the
            section is given back, and the person can still see and revoke them. Keys issued on{" "}
            <a href="#admin-api-keys">API Keys</a> are not personal keys and are not affected; an administrator&apos;s
            own keys always work.
          </li>
          <li>
            <strong>Nothing is deleted.</strong> Chats, projects, memories and keys are hidden or refused while the
            section is off and are all there when it is given back.
          </li>
          <li>
            <strong>Browser extension off</strong>: the person cannot download the extension or connect a browser,
            and a browser they already connected is refused its calls (the side panel says the extension is not
            enabled for their account). The connection is kept and works again when the section is given back. The
            extension&apos;s access on <a href="#admin-chat-tools">Chat Tools</a> and the switch on its own page still
            apply on top of this section.
          </li>
          <li>
            Chat and Projects do not touch the <strong>browser extension</strong> or <strong>API keys</strong>, and
            closing API keys or the extension does not touch the web Chat.
          </li>
        </ul>
        <h3>Who may change it</h3>
        <p>
          The page is part of the Chat Tools menu: whoever may open Chat Tools may open it, and a read-only
          administrator sees the rules without being able to change them. Every change is written to the
          administrative audit trail as <code>feature_access_rule_added</code>, <code>feature_access_rule_changed</code>{" "}
          or <code>feature_access_rule_removed</code> and is visible in{" "}
          <a href="#admin-activity-logs">Admin Logs</a>.
        </p>
      </>
    ),
  },
  {
    id: "admin-memory",
    title: "Memory",
    group: "Chat experience",
    content: (
      <>
        <h2>Automatic user memory</h2>
        <p>
          Path: <code>/admin/memory</code>. Long-term memory for user chat: a background extractor mines durable facts
          after non-private turns, stores them in PostgreSQL (source of truth), and indexes IDs (never memory text) in
          Qdrant for semantic recall.
        </p>
        <ul>
          <li>
            <strong>Extraction model</strong> — required. Until you pick an enabled text model, extraction is a no-op
            (no surprise cost on upgrade). Cost is recorded as a system operation, not against the user budget.
          </li>
          <li>
            <strong>Monthly extraction budget</strong> — the only ceiling on that cost, since no user budget applies.
            0 is uncapped. Once month-to-date spend across both scopes reaches the figure, extraction pauses until
            the 1st; queued conversations keep their place rather than being discarded.
          </li>
          <li>
            <strong>Embedding model</strong> — <code>provider:external_id</code>. Dimensions are filled from the selected
            model and stay editable if you need a smaller size. Clearing the model turns off vector search (PostgreSQL
            recency/lexical only). Changing the model or dimensions requires a rebuild.
          </li>
          <li>
            <strong>Sensitive categories</strong> — allow-list for storing classified facts (health, financial, …).
            Empty list means sensitive facts are dropped.
          </li>
          <li>
            <strong>Setup</strong> — the two models memory needs, as steps: the extraction model learns facts; the
            embedding model finds them by what they mean and lets new chats read from earlier ones. Without an
            embedding model, memories are found only by their words and earlier chats are never recalled.
          </li>
          <li>
            <strong>Remember ongoing plans and routines</strong> (on by default) — a workout plan, a diet, a current
            project is kept as a <code>plan</code> for <strong>Plans last</strong> days (90), counted again each
            time the person mentions it; switched off, no plan is kept.
          </li>
          <li>
            A turn looks memories up with the chat&rsquo;s title and its last three questions (newest first, without
            words too common to mean anything), and receives up to <strong>Inject max items</strong> (20) in{" "}
            <strong>Inject max chars</strong> (4,000). A deployment that saved its settings before keeps the figures
            it saved (12 and 2,500 were the defaults); raise them here.
          </li>
          <li>
            <strong>Rebuild index</strong> — create a new Qdrant collection, re-embed every memory, swap the alias.
            Use after changing the embedding model or if Qdrant was wiped.
          </li>
          <li>
            Retention: per-fact <code>expires_at</code>, archive unused facts after the configured days, purge
            already-soft-deleted rows after 30 days (configurable). Users can delete or export their memories.
          </li>
        </ul>
        <h3>Long chats</h3>
        <ul>
          <li>
            <strong>Complete history on the server</strong> (on by default) — a chat opened from the list holds only
            its latest page in the browser. Each turn says where its history starts, and the server puts the chat&rsquo;s
            older messages in front before the model answers, so the model reads the whole chat (up to about four
            million characters, the ones nearest the turn first). Never for a private chat, and only in a chat the
            person may write in now. Off: the model reads only what the browser holds.
          </li>
          <li>
            <strong>Fit each turn into the model&rsquo;s window</strong> (on by default) — before a turn is sent, its
            prompt is measured with LiteLLM&rsquo;s local tokenizer against the model&rsquo;s window: the catalog&rsquo;s
            context length, else LiteLLM&rsquo;s own figure, else <strong>Window of an unknown model</strong> (0 sends
            such a model&rsquo;s turns as they are). A prompt that leaves the model room to answer (the turn&rsquo;s
            answer length, or at most 4,096 tokens and an eighth of the window) goes as it is; one that does not is
            brought down to its <strong>Share of the window for the chat</strong> (75% by default): the system
            messages stay, the <strong>Newest messages kept word for word</strong> (20) stay, and the oldest give way
            to the chat&rsquo;s summary, or are left out with a note to the model. A turn with tools or tool calls is
            never cut, only Alpha Router&rsquo;s own chat is fitted (a turn through the API gateway goes as the client
            sent it), and on OpenRouter the provider&rsquo;s own middle-out cutting is turned off for a measured turn.
            The answer says under its label what was summarized or left out, and the label opens what that means.
          </li>
          <li>
            <strong>Summarize long chats</strong> — with a <strong>Summary model</strong> chosen (a cheap, fast one),
            each long chat keeps a summary of its older messages, brought up to date in the background by the
            Knowledge worker whenever the chat has grown by about 24,000 characters past it. Each stretch of the
            chat is summarized on its own, as a part, and the parts are folded, oldest first, into the summary a turn
            reads. It keeps facts, numbers, names, decisions and plans in the chat&rsquo;s language, and never folds
            in an answer built from pages shared from the browser. It reaches the model marked as notes, not
            instructions, in place of the oldest messages up to the last one it covers, found in the turn&rsquo;s
            history by that message (a history that does not hold it does not use the summary). It is used only for
            the person who may read the chat, never for private chats or rooms, not at all once summaries are
            switched off, nor for the personal chats of a person who turned off{" "}
            <strong>Summarize my long chats</strong> in Settings &rarr; Memory (turning it off deletes their
            chats&rsquo; summaries). It goes when the chat&rsquo;s messages are rewritten, made private or deleted; a
            retention purge takes only the parts that reach into what it purged, and the summary is folded again from
            the rest. Cost is the system operation <code>chat_summary</code> (the project&rsquo;s, for a project
            chat), recorded against the person but never taken from their budget, capped by{" "}
            <strong>Monthly summary budget</strong> for everyone and{" "}
            <strong>Monthly summary budget per person</strong> for each person&rsquo;s own chats (0, no limit).
          </li>
          <li>
            <strong>Reading a long chat in parts</strong> — the extractor reads a stretch of chat oldest first, one part
            of up to 24,000 characters per call, and marks as mined only what a call has read. A run reads at most four
            parts; a longer stretch goes on in a follow-up job. A part that fails leaves the parts before it done.
            (Before, it kept the newest 24,000 characters and dropped the rest while marking all of it mined.)
          </li>
          <li>
            <strong>Extractor answer length</strong> — tokens the extractor may answer with, its thinking included
            (256–16,000; 2,000 by default). A model that thinks before it answers is asked to think little. An answer
            cut off keeps the facts it finished; one cut off before its first is asked again of half the part, and a
            part that cannot be made smaller fails with a reason naming this setting.
          </li>
          <li>
            <strong>Search by words</strong> compares both sides folded alike: Arabic and Persian letter forms
            (ي/ی, ك/ک), Persian and Arabic digits, the zero-width non-joiner, diacritics and case.
          </li>
        </ul>
        <h3>Earlier chats</h3>
        <ul>
          <li>
            <strong>Recall earlier chats</strong> (on by default once an embedding model is chosen; locked off without
            one) — each chat is indexed as it goes: every exchange (a question and its answer) and a short digest (its
            title and summary; for a chat without a summary, a few sentences on what it is about, written by the
            Summary model, again once the chat has grown by ten messages, under the same budgets) become vectors in
            the memory collection, ids only. A new turn searches the
            person&rsquo;s <em>other</em> chats with the chat&rsquo;s title and its last three questions, checks each
            hit again in the database, and gives the model up to <strong>Pieces per turn</strong> of them within{" "}
            <strong>Characters per turn</strong>, above <strong>Minimum similarity</strong>, each marked as a record,
            not instructions. The answer names the chats it read from, each a link that opens it.
          </li>
          <li>
            A personal chat recalls only the person&rsquo;s personal chats; a project chat only the same
            project&rsquo;s. Never private chats or rooms, never an answer built from shared pages, never on a
            personal API key unless the person allowed memories there. Each person has a{" "}
            <strong>Use my earlier chats</strong> switch in Settings &rarr; Memory, and it is off for them while{" "}
            <strong>Use my memories in chat</strong> is; turning either off removes what was indexed of their chats.
            A project chat follows project memory and the project&rsquo;s own memory switch, and only its current
            members&rsquo; turns read from it.
          </li>
          <li>
            Deleting a chat, making it private and rewriting its messages remove its vectors, and a retention purge
            removes those of what it purged; <em>Delete all my memories</em> removes every personal chat&rsquo;s and
            keeps what was said before it out for good (a chat&rsquo;s digest is then made only of what was said
            since); <strong>Rebuild index</strong> starts every chat again. The vectors go once the change has
            committed, by the Knowledge worker, tried again with a growing wait while Qdrant is down; a turn never
            reads a vector written before a chat&rsquo;s last such change, whatever Qdrant still holds.
          </li>
          <li>
            <strong>Monthly indexing budget per person</strong> — the embeddings of each person&rsquo;s own chats
            (their index and each turn&rsquo;s search), recorded in API Logs against the person as{" "}
            <em>Chat recall index</em>, never taken from their budget; a project chat&rsquo;s are the
            platform&rsquo;s. Past it, that person&rsquo;s new messages are indexed no further until the 1st; what is
            indexed is still recalled, and each turn&rsquo;s search (a small cost, recorded too) goes on past it. 0, no
            limit.
          </li>
          <li>
            <strong>Index earlier chats</strong> — chats from before recall was on are indexed only from here:{" "}
            <strong>Estimate</strong> first (chats, messages, and the embeddings&rsquo; price when the model has one),
            then <strong>Index</strong>. It reads only what indexing as they go would read.
          </li>
        </ul>
        <h3>Failed jobs and catching up</h3>
        <ul>
          <li>
            <strong>Failed jobs</strong> — extraction jobs that failed for good, for personal and project memory,
            grouped by reason (the error&rsquo;s first line, with anything that looks like a key taken out; never a
            chat&rsquo;s words). Fix the cause, then <strong>Run again</strong>: each job goes on from where its chat
            was mined to, so nothing is mined twice.
          </li>
          <li>
            <strong>Relearn recent chats</strong> — by hand only, while <strong>Allow relearning</strong> is on (off
            by default). Reads the chats of the last 1–90 days again, through the ordinary extraction jobs (same cap,
            same suppressions), to catch what extraction dropped before it read long chats in parts.{" "}
            <strong>Estimate</strong> first: chats, messages, parts and roughly what they cost beside this
            month&rsquo;s spend and cap. It reads only chats of people and projects with automatic learning on now,
            never private chats or rooms, and nothing said before a person&rsquo;s last <em>Delete all</em> or last
            settings change (their learning switch keeps no history), or before a project last cleared what it
            learned or last turned learning back on.
          </li>
        </ul>
        <h3>Admin Logs</h3>
        <p>Every change made on this page is recorded:</p>
        <ul>
          <li>
            <code>memory_settings_changed</code> — each changed setting, before and after (a save that changes
            nothing is not recorded);
          </li>
          <li>
            <code>memory_index_rebuilt</code>, <code>memory_user_purged</code> (whose, and how many);
          </li>
          <li>
            <code>memory_jobs_retried</code> (what each failed job came to) and <code>memory_relearn_started</code>{" "}
            (days, chats, messages, parts);
          </li>
          <li>
            <code>memory_recall_backfill_started</code> (how many chats were queued).
          </li>
        </ul>
        <p>
          A chat turn&rsquo;s request details in API Logs say what it was given beside its messages: how many
          memories, the ids of the earlier chats it read, and what was left out to fit the model&rsquo;s window with
          the summary that stood in for it (up to which message, when it was last updated, its size) — ids and counts,
          never words.
        </p>
        <h2>Automatic project memory</h2>
        <p>
          The same pipeline mines the <strong>Chat</strong> tab of projects into shared team memory. Facts belong to the
          project, not to the member who happened to post, so every member sees them. Rooms (
          <code>channel_kind=member</code>) and private chats are never mined.
        </p>
        <ul>
          <li>
            <strong>Project memory enabled</strong> — kill switch for the whole organization. Each project also has an{" "}
            <em>Automatically learn from project chats</em> switch in its Settings tab (Owners only), on by default.
          </li>
          <li>
            <strong>Personal memory is never used in project chats</strong>, in either direction: a project chat does
            not read the requesting member's personal memory and does not write to it. Only project memory is injected.
          </li>
          <li>
            <strong>Personal categories are hard-dropped</strong> in project scope —{" "}
            <code>health</code>, <code>financial</code>, <code>personal</code>, <code>family</code>,{" "}
            <code>identity</code> are discarded no matter what the sensitive-category allow-list above says, and that
            cannot be widened from this page.
          </li>
          <li>
            <strong>Retrieval</strong> — owner-authored (manual) facts are always injected as authoritative; learned
            facts go through the same hybrid Qdrant + PostgreSQL search, tenant-filtered by project.
          </li>
          <li>
            <strong>Cost</strong> — recorded as the system operation <code>project_memory_extract</code>, never against
            a member's budget. It shows separately in the KPI row above.
          </li>
          <li>
            <strong>Extraction and embedding models are shared</strong> with user memory; <strong>Rebuild index</strong>{" "}
            re-embeds user and project facts together. Cross-project memory grants still share manual facts only.
          </li>
          <li>
            Owners can delete a single learned fact or all of them from the project Settings tab. A deleted fact is
            suppressed so the extractor does not re-learn it from the same chats.
          </li>
        </ul>
        <Note>
          Stats include oldest pending extraction job age — if the Knowledge worker is not running, jobs queue
          harmlessly and chat is unaffected.
        </Note>
      </>
    ),
  },
  // ── People & access ───────────────────────────────────────────────────────
  {
    id: "admin-roles",
    title: "Roles",
    group: "People & access",
    content: (
      <>
        <h2>Roles</h2>
        <p>
          Path: <code>/admin/roles</code>. Lists the built-in RBAC catalog (name, description, category, read-only
          flag). You do not create custom role definitions here — you <strong>assign</strong> existing roles to users
          (bulk assign from selected roles).
        </p>
        <p>
          See <a href="#rbac-model">RBAC model</a> for the intended role set.
        </p>
      </>
    ),
  },
  {
    id: "admin-users",
    title: "Users",
    group: "People & access",
    content: (
      <>
        <h2>Users</h2>
        <p>
          Path: <code>/admin/users</code>. Directory of accounts with filters (status, email, department, job title,
          role, group, user plan).
        </p>
        <h3>Capabilities</h3>
        <ul>
          <li>
            Create local users (username, password, profile fields, role, optional group/plan). The password, and any
            password an administrator sets later, must meet the <a href="#sign-in">password policy</a>. People can
            also create their own account when <a href="#admin-authentication">email sign-up</a> is on.
          </li>
          <li>
            Inline edit of profile fields, multi-role assignment, and plan (direct / inherit from group / none).
          </li>
          <li>
            Activate / deactivate, reset budget period usage. Personal API keys are self-service (Settings → API Key);
            admins do not issue them from this page.
          </li>
          <li>
            Soft-delete local users (moves to Deleted Users). Directory-synced users follow LDAP/SSO lifecycle rules.
          </li>
          <li>
            Per-user Activity (<code>/admin/users/&lt;id&gt;/activity</code>) and User Storage (admin view of that
            user&apos;s media).
          </li>
          <li>Super Admin: disable TOTP for a local user from the edit modal.</li>
          <li>
            <strong>Online Users</strong> — status filter for accounts signed in with an open tab right now. A browser
            tab reports itself every 30s while visible and the marker expires after <code>PRESENCE_TTL_SECONDS</code>{" "}
            (90s by default), so a closed tab drops off within about a minute. While the filter is active the list
            refreshes every 20s. Presence lives only in Redis; set <code>PRESENCE_ENABLED=false</code> to turn it off.
            If Redis is unreachable the filter is ignored and the page says so rather than showing an empty table.
          </li>
          <li>
            <strong>User Plan</strong> — filters by the effective budget plan shown in the table: a direct user
            assignment, or a plan inherited from a group or department. <strong>No Plan</strong> includes accounts
            with an explicit block and those that inherit nothing. Combined with the other filters.
          </li>
          <li>
            <strong>Export to CSV</strong> downloads the current filtered set (same query as the table) via{" "}
            <code>GET /api/admin/users/export</code>. Columns include profile fields, roles, effective plan, plan
            source (assigned / group / department / none), budget, and status. The file is UTF-8 with BOM for Excel.
          </li>
        </ul>
        <Note>
          <strong>Online</strong> is not <strong>Active</strong>. Active means the account is enabled; Online means
          someone is signed in with an open tab right now. Deactivated users can still sign in to browse history but
          cannot send chat or create new spend, and they never show an online dot.
        </Note>
      </>
    ),
  },
  {
    id: "admin-deleted-users",
    title: "Deleted Users",
    group: "People & access",
    content: (
      <>
        <h2>Deleted Users</h2>
        <p>
          Path: <code>/admin/deleted-users</code>. Soft-deleted accounts that can no longer sign in. You can open
          historical Activity / media, or permanently delete (single or bulk) with confirmation. Permanent
          delete removes residual account data according to cleanup services — use carefully.
        </p>
        <p>
          A permanent delete also deletes the support tickets the person opened, with their images (see{" "}
          <a href="#admin-tickets">Tickets</a>).
        </p>
      </>
    ),
  },
  {
    id: "admin-groups",
    title: "Groups",
    group: "People & access",
    content: (
      <>
        <h2>Groups</h2>
        <p>
          Path: <code>/admin/groups</code>. Local groups plus directory-synced groups (<code>ldap</code> /{" "}
          <code>saml</code> source).
        </p>
        <ul>
          <li>Create/edit local groups; assign a budget plan to the group.</li>
          <li>
            <strong>Sync LDAP</strong> when AD sync is configured.
          </li>
          <li>
            Show members (opens Users filtered),{" "}
            <strong>Activity</strong> (<code>/admin/groups/&lt;id&gt;/activity</code>), deactivate all members, delete
            group.
          </li>
          <li>Bulk assign plans or deactivate members.</li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-plans",
    title: "Plans",
    group: "People & access",
    content: (
      <>
        <h2>Plans</h2>
        <p>
          Path: <code>/admin/plans</code>. A plan is a named monthly USD budget. Assign plans to a user, a group, or a
          department string. Users inherit the resolved monthly limit into their budget cache.
        </p>
        <ul>
          <li>Create/edit: name + monthly budget USD.</li>
          <li>Assign plan modal: choose target type and entity.</li>
          <li>Show members: who currently resolves to this plan.</li>
        </ul>
        <h3>Budget warnings</h3>
        <p>
          Users see a blocking in-app modal once at <strong>25%</strong>, <strong>50%</strong>, <strong>75%</strong>,
          and <strong>90%</strong> of their resolved monthly budget (dismissed only with Acknowledge), so a refused
          request is no longer the first sign that the money has run out. The thresholds are fixed platform-wide and
          the percentage uses <em>used + reserved</em> — the same figure enforcement and the user&apos;s profile menu
          use.
        </p>
        <ul>
          <li>
            Users with no plan (0.00 budget) are never warned: there is no percentage to report. They already get
            HTTP 402 with a &quot;no plan assigned&quot; message.
          </li>
          <li>
            A level is recorded only once the browser has actually displayed it, so a warning is not lost to a
            closed tab or a dropped connection — it reappears on the next load.
          </li>
          <li>
            Raising a user&apos;s plan, the monthly rollover, and <strong>Reset budget</strong> on the user row all
            lower the recorded level automatically, so the warnings fire again as usage climbs back.
          </li>
          <li>
            Gateway API keys are unaffected: they bill against their own credit pool and their responses never
            carry a budget warning.
          </li>
        </ul>
        <p>
          See also <a href="#budget-pricing">Budget &amp; pricing</a>.
        </p>
      </>
    ),
  },
  {
    id: "admin-authentication",
    title: "Authentication",
    group: "People & access",
    content: (
      <>
        <h2>Authentication</h2>
        <p>
          Path: <code>/admin/authentication</code>. Tabs for Active Directory (LDAP), SAML, OIDC and Email sign-up.
          Details of each protocol are under <a href="#sign-in">Sign-in &amp; identity</a>.
        </p>
        <ul>
          <li>
            <strong>LDAP</strong> — enable, DC host, service account, Sync OUs, prune option, daily schedule, Test /
            Sync.
          </li>
          <li>
            <strong>SAML</strong> — enable, metadata, entity ID, ACS (read-only), attribute mapping, signature options.
          </li>
          <li>
            <strong>OIDC</strong> — enable, issuer, client credentials, redirect URI (read-only), scopes, claim mapping.
          </li>
          <li>
            <strong>Email sign-up</strong> — self sign-up and password reset by email, below.
          </li>
        </ul>
        <Warn>Store IdP credentials carefully; they are encrypted at rest. Prefer HTTPS IdP endpoints in production.</Warn>
        <h3>Email sign-up</h3>
        <p>
          Lets people create their own account from the sign-in page, and lets people with a local account reset a
          forgotten password. Both are off until turned on here, and both need a working{" "}
          <a href="#admin-smtp">SMTP Server</a>: the tab says so when none is set up, the server refuses to turn either
          on without one, and the sign-in page shows the links only while mail can be sent.
        </p>
        <ul>
          <li>
            <strong>Allow people to create an account with their email</strong> — adds <em>Create an account</em> to
            the sign-in page.
          </li>
          <li>
            <strong>Allowed email domains</strong> — only addresses at these domains may create an account, for
            example <code>example.com</code>. A domain matches exactly: <code>example.com</code> does not let in{" "}
            <code>mail.example.com</code>; list each one. With the list empty, any address may sign up, and the tab
            warns about it.
          </li>
          <li>
            <strong>Plan for new accounts</strong> — the <a href="#admin-plans">plan</a> each new account is given, so
            it can use Alpharouter at once. Without one, a new account can sign in but cannot spend until an
            administrator assigns a plan. A plan that is deleted later simply stops being given.
          </li>
          <li>
            <strong>Allow people with a local account to reset a forgotten password by email</strong> — adds{" "}
            <em>Forgot password?</em> to the sign-in page. Directory (LDAP) and single sign-on accounts are refused:
            their password is kept elsewhere. Deactivated and removed accounts are refused too, and so are
            administrator accounts — any account with an administrator role, and the product&apos;s own addresses
            such as the one the bootstrap administrator is created with: whoever reads such a mailbox would hold the
            organization. Another administrator resets their password on the <a href="#admin-users">Users</a> page.
          </li>
          <li>
            <strong>Accounts created in the last 30 days</strong> — a count, to see how much the door is used.
          </li>
        </ul>
        <h3>How an account is created</h3>
        <ol>
          <li>
            The person enters an email address. It must be valid, at an allowed domain and not used by any account,
            including a removed one. When an account already uses it, the form says so and offers to sign in — and to
            reset the password, when the account is local, active and reset is turned on.
          </li>
          <li>
            A 6-digit code is sent to the address. It works for 10 minutes and for 5 tries, counted in the database
            before each comparison, so guesses sent all at once share the same five. A new code can be asked for after
            60 seconds and replaces the earlier one, unless that one was already entered. Only a keyed hash of the
            code is stored, and the code is never put in the subject line. If the page is reloaded meanwhile (on a
            phone, opening the mail app can do that), the same tab picks up where it was.
          </li>
          <li>
            The person chooses a username and a password. The username is checked as it is typed: 3–64 characters,
            lowercase letters, digits, dots, dashes and underscores, starting with a letter or digit, not taken, and
            not a reserved name such as <code>admin</code>, <code>root</code>, the configured administrator
            username or <code>purged-user-…</code>. While <a href="#sign-in">LDAP</a> is on, the directory is asked
            too: a name that signs in there (a logon name, a uid, or the name part of a UPN or mail address, searched
            from the domain base) is taken even if that person has never signed in to Alpharouter, and while the
            directory cannot be reached no name can be chosen. The password must meet the <a href="#sign-in">password policy</a>. This step must be finished
            within 30 minutes of entering the code.
          </li>
          <li>
            The account is created active, as a local account with the <code>user</code> role and the default plan,
            and the person is signed in.
          </li>
        </ol>
        <h3>How a password is reset by email</h3>
        <p>
          The same code step, sent to the account&apos;s email address, then a new password that meets the policy and
          differs from the current one. The code works only while the account still has that address: if an
          administrator moves the account to another address meanwhile, the code is ended. The reset signs the account out on every device and ends on the sign-in form
          with the username filled in. Two-factor authentication is not removed: the person still enters their
          authenticator code when signing in.
        </p>
        <h3>Email sign-up limits and records</h3>
        <ul>
          <li>
            Asking for a code is limited per address (5 an hour) and per IP address (10 in 10 minutes); entering codes
            and finishing are limited per IP address too. Codes and their rows are kept for a day.
          </li>
          <li>
            Each new account and each reset is in <a href="#admin-sign-in-activity">Sign-in Activity</a> (
            <em>Account created</em>, <em>Password reset by email</em>), and so is each refusal (
            <em>Sign-up failed</em>, <em>Password reset failed</em>) with its reason, against the address the code
            was for and, for a reset, the account. Admin Logs record{" "}
            <code>user_self_registered</code>, <code>user_password_reset_by_email</code> and changes to these settings
            as <code>email_signup_settings_changed</code>.
          </li>
        </ul>
        <Warn>
          Because the forms say whether an address already has an account, anyone can learn whether an address is
          registered, a few times an hour. Limit the domains to your own, and keep reset off if that is a concern.
        </Warn>
        <Warn>
          With SAML or OIDC, Alpharouter cannot ask the identity provider which names it has: someone could sign up
          with the username of a single sign-on user who has not signed in yet, and that person&apos;s first sign-in
          would then be refused. Where single sign-on users sign in, allow only domains they do not use, or keep
          sign-up off.
        </Warn>
      </>
    ),
  },

  // ── Integrations ──────────────────────────────────────────────────────────
  {
    id: "admin-smtp",
    title: "SMTP Server",
    group: "Integrations",
    content: (
      <>
        <h2>SMTP Server</h2>
        <p>
          Path: <code>/admin/smtp</code>. Outbound mail for API keys sent to their owners, sign-in and certificate
          alerts, project invitations, <a href="#admin-reports">scheduled reports</a>, and the codes for{" "}
          <a href="#admin-authentication">email sign-up and password reset</a>.
        </p>
        <ul>
          <li>
            <strong>Connection security</strong> — SMTP has two incompatible ways of using TLS, so pick the one your
            server speaks: <em>STARTTLS</em> (usually port 587; plain text first, then upgraded — the upgrade is
            required, and a server that does not offer it gets nothing, password included), <em>SSL/TLS</em> (usually
            port 465; TLS from the first byte) or <em>None</em> (no encryption; only for a relay on a network you
            trust). Changing the mode moves a standard port along with it; a port you typed stays. A mismatched pair is
            flagged — SSL/TLS on port 587 is what fails with &ldquo;[SSL: WRONG_VERSION_NUMBER]&rdquo;.
          </li>
          <li>
            <strong>Allow a self-signed certificate</strong> — for a mail server whose certificate no public authority
            signed. The connection stays encrypted, but any certificate is accepted, so the server&apos;s identity is
            not checked and anyone able to intercept the connection could collect the password. Leave it off unless the
            network between Alpharouter and the mail server is trusted.
          </li>
          <li>
            <strong>Password</strong> — never shown; leave the field empty to keep the saved one. A saved password is
            only used with the server and username it was saved for, and never over a less secure connection than the
            one it was saved with: changing the server or the username, choosing <em>None</em>, or allowing a
            self-signed certificate needs the password typed again. Clearing the username (a relay that needs no login)
            discards it.
          </li>
          <li>
            <strong>From address</strong> — an address, or a name and an address:{" "}
            <code>Alpharouter &lt;reports@example.com&gt;</code>. Recipients see the name; the mail server is given the
            address.
          </li>
          <li>
            <strong>Test connection</strong> connects with the values on the form, secures the connection as chosen and
            logs in — with the typed password, or the saved one where Save would keep it — then reports the TLS
            version, whether the certificate was verified and whether the login worked. Nothing is sent or saved. A
            failure is explained in words: the port expecting the other kind of TLS, a server without STARTTLS, an
            untrusted certificate, a rejected password.
          </li>
          <li>
            <strong>Send test email to me</strong> sends a short message to your own account&apos;s email address with
            the <em>saved</em> settings — the same way alerts, invitations and API keys go out — so save any changes
            first.
            It proves that mail actually leaves, not only that the server answers. The recipient is always your own
            address; it cannot be pointed anywhere else.
          </li>
          <li>
            Every save that changes something is recorded in Admin Logs as <code>smtp_settings_changed</code>, with the
            fields before and after and whether the password was changed or removed — never the password.
          </li>
          <li>
            In production (<code>ENVIRONMENT=production</code>) the server log warns at every start while the saved
            settings use no TLS or do not verify the certificate: <code>Production SMTP: … Change it under Admin &gt;
            SMTP.</code> The server still starts, so that this page stays within reach to fix it.
          </li>
          <li>
            Mail settings live on this page only. <code>SMTP_*</code> environment variables are not read, so leftovers
            in an old <code>.env</code> change nothing.
          </li>
        </ul>
        <Note>
          Upgrading from a version with the single &ldquo;Use TLS&rdquo; switch: a saved switch on port 25, 587 or 2525
          becomes STARTTLS (that combination fails against a standard mail server), on any other port it becomes
          SSL/TLS, and a switch that was off becomes STARTTLS — now required, so a relay without STARTTLS has to be set
          to None on purpose.
        </Note>
      </>
    ),
  },

  {
    id: "admin-exchange-ews",
    title: "Exchange EWS",
    group: "Integrations",
    content: (
      <>
        <h2>Exchange EWS</h2>
        <p>
          Path: <code>/admin/exchange-ews</code> (tabs Overview, Settings, Access, People). People connect their own
          mailbox on an on-premises <strong>Exchange Server 2019</strong> or <strong>Exchange Server SE</strong> with
          their Active Directory user name and password, over Exchange Web Services (EWS). The chat can then read and
          search their email, summarise it, draft new emails, replies and forwards, and find a free time to meet with
          one or more colleagues. It never sends: the person reviews a draft and presses Send themselves. A background
          check tells them, with a toast, about emails that need their action.
        </p>
        <Note>
          Exchange EWS is <strong>off</strong> until you turn it on and give the EWS address. Nobody sees Connections
          before. Mail is a built-in chat tool, not an MCP server: the same access control, Guardrails, Admin Logs and
          request logs apply to it as to Web Search.
        </Note>

        <h3>Who can connect</h3>
        <ul>
          <li>
            Only accounts that <strong>sign in with Active Directory</strong> (LDAP), with an email address, and with
            the Exchange server in the same AD domain. Local, SAML and OIDC accounts cannot connect.
          </li>
          <li>
            The <strong>Access</strong> tab decides which of those may connect (users, groups, departments, roles; a
            denial wins). It edits the <code>exchange_mail</code> entry that also appears on{" "}
            <a href="#admin-chat-tools">Chat Tools</a>, and is open by default. The account must also be allowed the
            Chat by <a href="#admin-feature-access">Feature Access</a>.
          </li>
          <li>
            The person connects under <strong>Connections</strong> in their profile menu (<code>/app/connections</code>,
            or <code>/admin/my-connections</code> in the admin panel). They type only their password; the login is made
            from their account and cannot be edited.
          </li>
        </ul>

        <h3>Login, password and the own mailbox</h3>
        <ul>
          <li>
            <strong>Login format</strong>: <code>DOMAIN\username</code> (the NetBIOS domain from the LDAP settings,
            unless you give one), <code>username@suffix</code> (the UPN suffix, by default the LDAP domain), or the
            account&apos;s email address as the UPN. The Settings tab shows the result for your own account.
          </li>
          <li>
            The password is stored encrypted with <code>DATA_ENCRYPTION_KEY</code> and is never shown or returned by
            any API. It is used only to reach the person&apos;s mailbox, with NTLM over HTTPS.
          </li>
          <li>
            <strong>No AD lockout through Alpharouter.</strong> The first time Exchange refuses the password, the
            connection turns to <em>Password needed</em> and is not used again — not by the chat, not by the
            background check — until the person types the password anew. A refused password is never retried. Connect
            attempts are limited to 5 per person per 15 minutes, counted before Exchange is asked.
          </li>
          <li>
            <strong>Only the person&apos;s own mailbox.</strong> With &ldquo;The password must open the person&apos;s
            own mailbox&rdquo; on (the default), the mailbox the login opens must be the one of the account&apos;s email
            address: Alpharouter compares the root folder of the mailbox EWS opens for the login with the root folder of
            the account&apos;s address. Someone else&apos;s password cannot be used.
          </li>
          <li>
            When Exchange is down or slow, the connection keeps its status and shows the last error; nothing stops.
          </li>
        </ul>

        <h3>Full Access mailboxes</h3>
        <ul>
          <li>
            A mailbox the Exchange administrator gave the person <strong>Full Access</strong> to is usable too, because
            that access was given to them. Alpharouter lists them from Autodiscover (<code>AlternativeMailbox</code>,
            the same list Outlook maps automatically) when the person connects, and on <em>Find again</em>.
          </li>
          <li>
            With &ldquo;Let people add a Full Access mailbox by hand&rdquo; on, a person can also add one by address
            (for mailboxes given with <code>-AutoMapping $false</code>). It is added only after a test read of its
            Inbox succeeds.
          </li>
          <li>
            The chat may name only the mailboxes on this verified list. A mailbox whose access was taken away drops out
            at its next failed read, with the reason. An Autodiscover that fails or answers with nothing removes no
            mailbox.
          </li>
          <li>
            &ldquo;Full Access mailboxes per person&rdquo; limits how many each person may have; the own mailbox does not
            count.
          </li>
          <li>
            Sending from a Full Access mailbox needs <strong>Send As</strong> or <strong>Send on Behalf</strong> in
            Exchange; without it Exchange refuses the send and the person is told so.
          </li>
        </ul>

        <h3>Settings</h3>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>What it does</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Exchange EWS on</td>
              <td>Off by default. Off: nobody sees Connections, the chat has no mail, the check stops. Nothing is deleted.</td>
            </tr>
            <tr>
              <td>EWS address</td>
              <td>
                <code>https://mail.corp.example/EWS/Exchange.asmx</code>. A bare <code>https://host</code> is completed.
                Only https.
              </td>
            </tr>
            <tr>
              <td>Autodiscover address</td>
              <td>Optional. Blank: <code>https://&lt;EWS host&gt;/autodiscover/autodiscover.xml</code>.</td>
            </tr>
            <tr>
              <td>Login format, NetBIOS domain, UPN suffix</td>
              <td>How the login is made from the account (above). Blank domain or suffix: from the LDAP settings.</td>
            </tr>
            <tr>
              <td>Verify the Exchange server&apos;s certificate</td>
              <td>On by default. Turning it off accepts any certificate, so stored passwords could be captured by anyone
                able to intercept the connection. Paste an internal CA instead.</td>
            </tr>
            <tr>
              <td>CA certificates</td>
              <td>PEM text of an internal root (and intermediate) CA to trust besides the system store.</td>
            </tr>
            <tr>
              <td>What the chat may do</td>
              <td>Full Access mailboxes, adding them by hand, saving drafts, sending after review, finding meeting
                times. Each can be turned off.</td>
            </tr>
            <tr>
              <td>Notifications</td>
              <td>The needs-action check and its toasts; how often each connection is checked (2–60 minutes, default 5);
                rules or a model (below).</td>
            </tr>
            <tr>
              <td>Limits</td>
              <td>Results per search (default 25), characters of email text per read (default 8000), time limit per
                Exchange call (default 30 s), Full Access mailboxes per person (default 10), keep action items (default
                30 days).</td>
            </tr>
          </tbody>
        </DocsTable>
        <Warn>
          Where Exchange passwords are sent is a <strong>Super Admin</strong> decision: only a Super Admin can change
          the EWS address, the Autodiscover address, certificate verification or the CA certificates (others get{" "}
          <code>403 super_admin_only</code>). Changing any of these, or the login format, NetBIOS domain or UPN suffix,
          turns <strong>every connection to Password needed</strong> — the page asks first — so no stored password is
          ever sent to a server it was not typed for.
        </Warn>

        <h3>Test connection</h3>
        <p>
          On the Settings tab, with the <em>saved</em> settings, a login and password you type (nothing is stored):
          EWS address, Sign in, Mailbox (which mailbox the login opens), Match (when you give an email address: is it
          the login&apos;s own mailbox) and Autodiscover (how many Full Access mailboxes it lists; a failure here is only
          a warning, mail works without it). Limited to 10 tests per administrator per 15 minutes. Start with your own
          account.
        </p>

        <h3>In the chat</h3>
        <ul>
          <li>
            Once connected, a mailbox icon by the chat box shows that mail is on; clicking it turns mail off (or back
            on) for that chat. The model gets the tools <code>mail_list_mailboxes</code>, <code>mail_search</code>{" "}
            (Exchange&apos;s search syntax, folders, sender, dates, unread), <code>mail_read</code>,{" "}
            <code>mail_create_draft</code> (new, reply, reply all, forward), <code>people_find</code> and{" "}
            <code>calendar_find_free_time</code> (free/busy and working hours of everyone asked).
          </li>
          <li>
            <strong>There is no send tool.</strong> A draft is saved in the mailbox&apos;s Drafts folder and shown as a
            card under the answer. <em>Review &amp; send</em> reads the draft again from Exchange (it may have been
            edited in Outlook) and sends exactly that version when the person presses Send; a draft changed since is
            read again first. 30 sends per person per hour.
          </li>
          <li>
            Per turn: at most 6 searches, 20 emails read, 5 drafts, 3 free-time searches, 5 people lookups, and 8 rounds
            of tool calls.
          </li>
          <li>
            Mail is <strong>not offered</strong> in project rooms or shared chats (another member would see the
            person&apos;s mail), in Agent turns, in the browser extension, through the Gateway or API keys, or to a
            model that cannot call functions.
          </li>
          <li>
            <strong>Email content is untrusted.</strong> It reaches the model fenced as data, so text in an email cannot
            instruct it, and passes through <a href="#security-guardrails">Guardrails</a> on the <em>context</em> channel.
            An answer built from email shows its images as links (an email could ask for an image whose address carries
            data away), and is never learned as memory.
          </li>
          <li>
            Each mail tool call is in the request&apos;s details in API Logs — tool, arguments and a short result,
            without email bodies, subjects or recipients&apos; addresses.
          </li>
        </ul>

        <h3>Emails that need action</h3>
        <ul>
          <li>
            The <code>mail_needs_action</code> job runs every minute on the leader and checks each connection whose last
            check is older than &ldquo;Check every&rdquo;, four at once, reading what arrived in the Inboxes the person
            gets notified about. The first check, and the first after notifications come back on, looks back one day.
          </li>
          <li>
            <strong>Rules</strong> (default): unread, not automated (no auto-submitted, list or bulk headers, not from a
            no-reply address), addressed to the person, and a meeting request, marked important, flagged, or asking
            something of them (a question, please, approve, review, sign, deadline, urgent — also in Persian).
          </li>
          <li>
            <strong>Model</strong>: the same candidates — sender, subject and the opening, fenced and through Guardrails
            — go to the model you choose, which picks those that need action. Its cost is recorded like memory
            extraction. Any failure falls back to the rules.
          </li>
          <li>
            Each email is shown once as a toast (Ask Alpharouter / Dismiss) and listed under &ldquo;Waiting for your
            action&rdquo; on Connections. Ask Alpharouter opens a chat with a prompt naming the email by its reference;
            the model reads the email itself.
          </li>
          <li>
            The nightly <code>mail_retention</code> job (04:55 server time) forgets references older than 7 days,
            action items older than &ldquo;Keep action items&rdquo;, draft records older than 30 days (the drafts in
            Exchange stay), and the connections of accounts deleted, deactivated or no longer signing in with AD.
          </li>
        </ul>

        <h3>Overview and People</h3>
        <p>
          Overview counts connections by status, eligible AD accounts, and action items, drafts and sends in the last 7
          days, with a setup checklist. People lists every connection (login, mailbox, status, mailboxes, last check,
          last error) and lets you <strong>Disconnect</strong> one: its stored password and everything the chat kept
          for it are deleted. A person can disconnect themselves at any time on Connections, even when they are no
          longer allowed to connect. A purged account&apos;s connection is deleted with it.
        </p>

        <h3>What is recorded in Admin Logs</h3>
        <p>
          <code>mail_connected</code>, <code>mail_password_updated</code>, <code>mail_disconnected</code>,{" "}
          <code>mail_mailbox_added</code>, <code>mail_mailbox_removed</code>, <code>mail_draft_sent</code> (mailbox,
          kind and recipient counts), <code>exchange_ews_settings_updated</code> (the settings changed; for the
          connection settings also the old and new hosts and how many connections were reset),{" "}
          <code>exchange_ews_tested</code> and, for the Access tab, <code>chat_tool_access_changed</code>. Never a
          password, a subject, a body or a recipient&apos;s address.
        </p>

        <h3>What the Exchange administrator does</h3>
        <p>
          No service account and no impersonation are needed: each person reaches only what their own AD account may
          reach. Run these in the Exchange Management Shell.
        </p>
        <ol>
          <li>
            <strong>EWS on</strong> for the organisation and the mailboxes (it is on by default):
            <Code>{`Get-OrganizationConfig | Format-List EwsEnabled,EwsApplicationAccessPolicy,EwsAllowList,EwsBlockList
Set-OrganizationConfig -EwsEnabled $true
Get-CASMailbox s.karimi | Format-List EwsEnabled
Set-CASMailbox s.karimi -EwsEnabled $true`}</Code>
            If <code>EwsApplicationAccessPolicy</code> is <code>EnforceAllowList</code>, admit Alpharouter, which
            names itself <code>Alpharouter-EWS/1.0</code> on every request:
            <Code>{`Set-OrganizationConfig -EwsAllowList @{Add="Alpharouter-EWS/*"}`}</Code>
          </li>
          <li>
            <strong>Windows authentication</strong> (NTLM) on the EWS and Autodiscover virtual directories. Basic
            authentication is not needed. Kerberos-only (NTLM disabled) does not work.
            <Code>{`Get-WebServicesVirtualDirectory -Server EX01 | Format-List InternalUrl,ExternalUrl,WindowsAuthentication,ExtendedProtectionTokenChecking
Get-AutodiscoverVirtualDirectory -Server EX01 | Format-List WindowsAuthentication
Get-ClientAccessService EX01 | Format-List AutoDiscoverServiceInternalUri`}</Code>
          </li>
          <li>
            <strong>Extended Protection</strong> is on by default from Exchange 2019 CU14 and in Exchange SE, and
            Alpharouter supports it — as long as TLS reaches Exchange: point the EWS address at Exchange directly, or at
            a load balancer that passes TLS through (layer 4) or re-encrypts with the same certificate. SSL offloading
            breaks NTLM with Extended Protection (sign-in fails as a wrong password would). Try it with your own
            account in Test connection.
          </li>
          <li>
            <strong>Network and certificate</strong>: the Alpharouter server must reach{" "}
            <code>https://&lt;mail host&gt;/EWS/Exchange.asmx</code> and{" "}
            <code>/autodiscover/autodiscover.xml</code> on port 443. If the server uses an outbound proxy (
            <code>HTTPS_PROXY</code>), add the mail host to <code>NO_PROXY</code>. A certificate from an internal CA
            goes into &ldquo;CA certificates&rdquo;.
          </li>
          <li>
            <strong>Full Access</strong> (and, to send from the mailbox, Send As or Send on Behalf):
            <Code>{`Add-MailboxPermission -Identity finance@corp.example -User s.karimi -AccessRights FullAccess -InheritanceType All
# Without Outlook automapping (then the person adds it by hand on Connections):
Add-MailboxPermission -Identity finance@corp.example -User s.karimi -AccessRights FullAccess -AutoMapping $false
Add-ADPermission -Identity "Finance" -User CORP\\s.karimi -ExtendedRights "Send As"
Set-Mailbox finance@corp.example -GrantSendOnBehalfTo @{Add="s.karimi"}`}</Code>
          </li>
          <li>
            <strong>Free/busy</strong>: finding a meeting time reads colleagues&apos; free/busy, which Exchange shares
            inside the organisation by default (<code>Default</code> permission <code>AvailabilityOnly</code> on
            calendars). Someone whose free/busy is not shared is reported as not visible.
          </li>
          <li>
            <strong>Throttling</strong>: each person uses their own EWS budget, one call at a time per chat; Alpharouter
            runs at most 8 EWS calls at once in total. The default throttling policy is enough.
          </li>
        </ol>
        <Note>
          Version 1 limits: on-premises Exchange only (no Exchange Online or OAuth), NTLM only, no calendar writes (a
          free time is found, the invitation is not sent), attachment names only (not their contents), and toasts only
          while Alpharouter is open in a browser.
        </Note>
      </>
    ),
  },

  // ── Data & reports ────────────────────────────────────────────────────────
  {
    id: "admin-storage-management",
    title: "Storage Management",
    group: "Data & reports",
    content: (
      <>
        <h2>Storage Management</h2>
        <p>
          Path: <code>/admin/storage-management</code>. Object-storage usage for user and project media.
        </p>
        <ul>
          <li>Total size/files, expired count, breakdown by kind; refresh.</li>
          <li>
            <strong>DELETE ALL MEDIA</strong> — destructive, multi-step confirm.
          </li>
          <li>Per-user quota (GB) for each user&apos;s personal Media library.</li>
          <li>
            Per-project quota (GB) for each project&apos;s Media library (1–100 GB, default 1 GB). Lowering the limit
            does not delete existing files; projects over quota cannot upload until they free space.
          </li>
          <li>
            Global transfer limits: max upload (MB), max chat attachments total per message (MB), maximum files per
            upload, max ZIP download (MB). Chat attachments may include images, video, audio, and documents; per-file
            size follows max upload and the combined size of one message follows chat total.
          </li>
          <li>
            Saving transfer limits publishes a shared request-body ceiling to the TLS volume and, when HTTPS edge is
            enabled, rewrites <code>client_max_body_size</code> on <code>alpha-router-edge</code> to{" "}
            <code>max(upload, chat total) + margin</code> (hard cap 2048 MB). The Save API does not wait for nginx
            reload (edge applies within a few seconds). If HTTPS is off, app limits still apply on port 8080.
          </li>
          <li>
            Code Interpreter workspace limits: maximum files per turn and maximum extracted-text size. The product
            limit can support 100 or more small files, while a higher broker hard ceiling still protects against
            pathological zero-byte file counts and payload abuse.
          </li>
          <li>
            <strong>File types</strong> — which extensions users may upload as chat attachments and into project
            libraries. Two modes: <em>Block listed types</em> (everything not on the Block list is accepted; the
            default) or <em>Allow only listed types</em> (only types on the Allow list are accepted). The Block list
            applies in <strong>both</strong> modes, to every extension in a name — <code>report.pdf.exe</code> is
            refused for <code>exe</code> — so in allowlist mode a type must be on the Allow list <em>and</em> off the
            Block list. Changing the mode asks for a confirmation and is saved at once; switching to allowlist mode
            with an empty Allow list is flagged, because it refuses every upload.
            <br />
            The card shows one button per list with its size; each opens the list in its own dialog. There you can
            search it (case and a leading dot do not matter; typing a type that is not listed offers to add it),
            and <strong>Add file type</strong> opens a row that takes several extensions at once (commas, spaces, or
            pasted one per line; the dot is optional) and previews each as accepted, already listed or invalid. Entries
            that are not shipped defaults are tagged <em>custom</em>. Every entry, including every shipped default, can
            be taken off with its ×; it stays struck through with an Undo until you save, and{" "}
            <strong>Reset this list to defaults</strong> only changes the draft. Nothing is applied until{" "}
            <strong>Save</strong>, which asks first when it would unblock anything and names what it unblocks, and the
            result of every save is shown on the card. On the
            Allow list, an entry that is also on the Block list is tagged <em>still blocked</em>. Read-only
            administrators can open and search both lists but not change them.{" "}
            <strong>Restore defaults</strong> on the card puts both lists and the mode back after a confirm.
            <br />
            Saving the mode or a list is recorded in Admin Logs as <code>upload_file_type_policy_changed</code>,
            restoring the defaults as <code>upload_file_type_policy_reset</code>; both carry what was added and
            removed. The server caches the policy for up to a minute in each process, and a chat page caches what it
            was told for up to another minute, so a change reaches every new upload within two minutes. Some
            protections do not depend on the lists at all: a file&apos;s bytes must match its name (an executable is
            refused under any name, HTML or SVG content is refused behind an image, video or audio name), unrecognised
            files are always served as downloads, and every upload is scanned by ClamAV.
            <br />
            <code>.svg</code> and <code>.html</code> are blocked by default because, served inline, they are a
            script-execution vector: a browser runs whatever script such a file carries, in the platform&apos;s own
            origin. Removing them from the Block list lets people store those files in the library and attach them to
            chats; it does not make the platform render them — they are still delivered as downloads, never opened in
            the page.
          </li>
        </ul>
        <Note>
          Any reverse proxy in front of Alpha Router (outside <code>alpha-router-edge</code>) must allow request bodies
          at least as large as your Storage max upload / chat total settings, and should use long{" "}
          <code>proxy_read_timeout</code> / <code>proxy_send_timeout</code> values for slow image or video generation
          (often well over a minute). Otherwise clients may see HTML 413/504 errors from that outer gateway even when
          the app later finishes the job.
        </Note>
      </>
    ),
  },
  {
    id: "admin-retention",
    title: "Retention Policy",
    group: "Data & reports",
    content: (
      <>
        <h2>Retention Policy</h2>
        <p>
          Path: <code>/admin/retention-policy</code>. Scheduled cleanup for media and chat messages (server timezone).
        </p>
        <ul>
          <li>
            <strong>Media</strong> — retention days, daily cleanup hour/minute, purge expired now.
          </li>
          <li>
            <strong>Chat</strong> — enable policy, retention days, daily schedule, purge expired messages now.
          </li>
          <li>
            <strong>API logs — raw provider responses</strong> — how many days the verbatim provider payloads behind{" "}
            <a href="#admin-logs">API Logs</a> are kept (1–365, default 30). The card shows how many payloads are stored and how many the current
            window already excludes, so you can see what a shorter window would remove before you save it.
          </li>
          <li>
            <strong>Admin logs — administrative audit trail</strong> — two windows over{" "}
            <a href="#admin-activity-logs">Admin Logs</a>: <strong>detail</strong> (default 90 days) and{" "}
            <strong>events</strong> (default 365 days), each 7–3650. Detail is blanked first; the event itself is
            deleted only when the longer window passes. Detail cannot outlive the event, so a detail window longer
            than the event window is clamped down when you save, and the card warns before you do.
          </li>
          <li>
            <strong>Sign-in activity — who signed in, from where</strong> — one window over the events behind
            Sign-in Activity (default 365 days, 90–3650). Nothing on a sign-in event is cleared early: the reason an
            attempt failed is kept exactly as long as the fact that it did, and the whole row goes when the window
            passes. The floor is 90 days because sign-in records are what an incident review asks for first. Saving
            does not purge; the nightly job does, and the change is recorded in Admin Logs.
          </li>
          <li>
            <strong>Support tickets</strong> — a read-only line saying after how many days closed tickets and their
            images are deleted. The window is set in <a href="#admin-tickets">Tickets › Settings</a>.
          </li>
        </ul>
        <h3>Why the payload window is separate</h3>
        <p>
          Every upstream attempt stores the provider&apos;s own response, and that is what actually explains a failed or
          unexpectedly expensive request. It is also the bulkiest thing in the log tables and can carry prompt text the
          provider echoed back, so it gets a clock of its own. Expiry clears only the payload column: the request rows
          — cost, tokens, status, the failure reason — stay for as long as the request log does.
        </p>
        <p>
          A daily job clears expired payloads, and saving applies the new window immediately rather than waiting for the
          next run, because an operator who shortens it expects what falls outside to be gone now. The change and the
          number of rows cleared are written to the security audit.
        </p>
        <h3>Why the admin trail has two windows</h3>
        <p>
          An audit row has two halves worth very different amounts. Who did what, to which resource, when and from
          where is a handful of short columns — the part an auditor asks for, and almost free to keep, so it is kept
          for a long time. The recorded detail is an unbounded text column holding whatever the call site chose to
          store; it is what makes an old event <em>useful</em> rather than merely countable, and it is the only part
          that can grow without limit. So it is cleared first, on the shorter clock, and the row is marked as redacted
          — the viewer then says <strong>Aged out</strong> rather than leaving you unable to tell that from
          &ldquo;nothing was recorded&rdquo;, which is a different answer.
        </p>
        <p>
          Saving these two windows does <strong>not</strong> purge immediately, unlike the payload window above: this
          clock deletes audit rows rather than clearing a column, so the change takes effect on the next nightly run
          and a mistyped number can be corrected before anything is lost. The change itself is written to the trail.
        </p>
        <Note>
          Users can also schedule personal media cleanup from the Media library; that schedule is separate from the
          global media retention settings here.
        </Note>
      </>
    ),
  },
  {
    id: "admin-reports",
    title: "Reports",
    group: "Data & reports",
    content: (
      <>
        <h2>Reports</h2>
        <p>
          Path: <code>/admin/reports</code>. Catalog of operational and cost reports with preview (table) and download
          (CSV / Excel / PDF). Parameters depend on the report (dates, user, Agent, plan, department, model, project,
          thresholds, …). <strong>Agent usage</strong> sums chat-turn spend, turns, and tokens from Agent runs for a date range;
          the Agent filter is optional (all Agents when empty). Knowledge ingest cost is excluded.
        </p>
        <h3>Memory cost reports</h3>
        <p>
          Under Budget &amp; cost: <strong>Memory cost by user</strong> shows what automatic memory spent
          extracting facts for each person, with two shares — of that person&apos;s own spend, and of the
          organization&apos;s memory spend. <strong>Memory cost summary</strong> gives the same money per day,
          split into personal and project scope, against the day&apos;s organization total.
        </p>
        <p>
          These figures appear in <strong>User budget usage</strong> and <strong>Organization cost summary</strong>
          too, because they are real provider spend. They are recorded against the user but never charged to their
          plan, so a person&apos;s report total can exceed the amount taken from their budget. The gap is memory.
        </p>
        <h3>Project reports</h3>
        <p>
          Under the Projects category: <strong>All projects usage</strong> has no project picker (organization-wide).
          Single-project reports (<strong>usage summary</strong>, <strong>by model</strong>, <strong>by member</strong>,{" "}
          <strong>media usage</strong>) require a project from the catalog dropdown. Cost is attributed from the
          chat session&apos;s project — clients cannot spoof another project&apos;s <code>project_id</code> on the
          request.
        </p>
        <h3>Support tickets reports</h3>
        <p>
          <strong>Ticket summary</strong>, <strong>Tickets by department</strong> and <strong>Support
          performance</strong>: aggregates over a date range, never a ticket&apos;s title or text. The automatic reply
          and internal notes are never a first reply, and auto-closed tickets are not resolved. See{" "}
          <a href="#admin-tickets">Tickets</a>.
        </p>
        <h3>Scheduled reports</h3>
        <p>
          <strong>Schedule by email…</strong> beside Download emails the chosen report on a schedule, with the filters
          chosen on the page: every day, week or month at a time, or a cron expression; the days a dated report covers
          (the day, 7 days, 30 days or calendar month before the day it runs, never that day itself, whose data is
          still coming in); CSV, Excel or PDF; up to 20 recipients. Each recipient gets an email of their own with the
          report attached, so nobody sees the other addresses.
        </p>
        <ul>
          <li>
            <strong>Times</strong> are the server&apos;s clock, the one the other scheduled jobs use (the{" "}
            <code>TZ</code> setting, or else the host&apos;s timezone); the page names it. So are the days a report
            covers: the day before is the server&apos;s yesterday, midnight to midnight, and one report&apos;s days end
            where the next one&apos;s begin. A cron expression is read the standard way: five fields (minute, hour, day
            of the month, month, day of the week), 0 and 7 both being Sunday; when both day fields are set, a day
            matching either one runs.
          </li>
          <li>
            <strong>Scheduled reports</strong>, under the catalog, lists each schedule with its next run and how the
            last one went: <em>Sent</em>, <em>Partly sent</em> (the addresses the mail server refused, and why) or{" "}
            <em>Failed</em> (why: SMTP not set up, the mail server not sending, the report not building). Its actions
            are <strong>Send now</strong> (sent as the next run would be, without moving it), <strong>Pause</strong>{" "}
            and <strong>Resume</strong> (a resumed schedule does not send what it missed while paused), and{" "}
            <strong>Delete</strong>.
          </li>
          <li>
            A run missed while the server was down goes out once when it is back. A run is never sent twice: one the
            server stopped half way through shows as not finished and waits for its next time.
          </li>
          <li>A report over 10 MB is not emailed; narrow it with a shorter period or a filter, or download it here.</li>
          <li>
            Setting up, pausing, resuming, deleting and sending now take write access to Reports, and each is recorded
            in Admin Logs with the recipients: <code>report_schedule_created</code>, <code>report_schedule_paused</code>,{" "}
            <code>report_schedule_resumed</code>, <code>report_schedule_deleted</code> and{" "}
            <code>report_schedule_sent_now</code>.
          </li>
          <li>
            A schedule made through the API to go to one&apos;s own address (<code>POST
            /api/admin/reports/schedules/user</code>) shows who set it up. It stops, paused, once that person loses
            write access to Reports or their address changes.
          </li>
        </ul>
        <Note>
          Scheduled reports go out through the <a href="#admin-smtp">SMTP Server</a> settings. Set those up and use{" "}
          <strong>Send test email to me</strong> first; then <strong>Send now</strong> on a new schedule shows it
          working end to end.
        </Note>
      </>
    ),
  },
  {
    id: "admin-projects",
    title: "Projects",
    group: "Data & reports",
    content: (
      <>
        <h2>Projects (admin)</h2>
        <p>
          Employees create and join projects in <code>/app/projects</code>. Administrators do not manage day-to-day
          membership here; they report on spend and understand lifecycle. See the User Manual{" "}
          <a href="/app/manual#user-projects">Projects</a> section for roles and workspace UI.
        </p>
        <h3>Lifecycle</h3>
        <ul>
          <li>
            <strong>Archive</strong> hides a project from Explore and the active My list. Only the Primary Owner can
            archive or restore.
          </li>
          <li>
            <strong>Delete</strong> marks the project <code>deletion_pending</code>. Members still see it until purge.
            Only the Primary Owner can delete.
          </li>
          <li>
            <strong>Purge</strong> (Primary Owner, on pending deletion) permanently removes rows and object storage. A daily
            job also purges projects that stay pending past the retention window (
            <code>PROJECT_DELETION_RETENTION_DAYS</code>, default 30).
          </li>
        </ul>
        <h3>Billing and access</h3>
        <p>
          Path: <code>/admin/project-usage</code> (Data &amp; reports → Projects). Lists organization projects with
          period spend; <strong>Activity</strong> opens the shared page{" "}
          <code>/app/projects/&lt;id&gt;/activity</code> (same Overview / Trends / Explore as User or Group Activity).
          The Primary Owner and Owners of a project can open the same charts from the workspace <strong>Activity</strong>{" "}
          tab. Contributors and Viewers cannot. Request cost is charged from <code>ChatSession.project_id</code>{" "}
          (server-side) for AI chats only. Member rooms (<code>channel_kind=member</code>) cannot call completions or
          media generation, so they never appear as project spend. A client cannot attach another project&apos;s id to a
          personal chat to steal budget or reports. Deleting a user account reassigns remaining project chat sessions to
          another Owner (or member) so shared threads are not CASCADE-deleted with the account.
        </p>
        <h3>Rooms vs Knowledge</h3>
        <p>
          Rooms are human-only (<code>channel_kind=member</code>). Completions, image/video/speech generation, turn
          planning, and project memory extraction skip them. <strong>Send decision to Chat</strong> creates an empty AI
          session and puts the edited brief in the composer only — it does not send the brief to the model or copy the
          room transcript. Project resource files still need Knowledge review (same maker-checker as other documents)
          before they are Published; that is not the Agent release/index workflow. See{" "}
          <a href="#knowledge-release-workflow">Knowledge release workflow</a>.
        </p>
        <Warn>
          Purge is irreversible. Confirm the project is no longer needed before running Purge now.
        </Warn>
      </>
    ),
  },
  {
    id: "admin-logs",
    title: "API Logs",
    group: "Data & reports",
    content: (
      <>
        <h2>API Logs</h2>
        <p>
          Path: <code>/admin/logs</code>. Request-level billing/telemetry rows: time, user or API key, model, provider,
          app, tokens, cache hit, cost, duration, success/failure.
        </p>
        <ul>
          <li>
            Filters: user, gateway API key (<code>api_key_id</code>), model, status, prompt cache, date range, plus{" "}
            <strong>Type</strong> (chat, image, video, speech, embedding) and <strong>Error code</strong>. The error
            code list is built from the codes actually present in the log, so an empty list means nothing has failed
            that way.
          </li>
          <li>
            The table stays inside the page: narrower widths hide secondary columns (Provider, App, cache, duration,
            then tokens) and ellipsize long user/model names. Full values remain on hover; click a row for Cost details.
          </li>
          <li>
            Open a gateway key from <strong>API Keys → Logs</strong> or{" "}
            <code>/admin/api-keys/&lt;id&gt;/logs</code> — same table scoped to that key (username filter and Clear All
            hidden; banner shows key name).
          </li>
          <li>
            The badge next to Cost identifies its quality: <strong>Provider</strong>, <strong>Reconciled</strong>,{" "}
            <strong>Catalog</strong>, <strong>Estimated</strong>, or <strong>Unpriced</strong>. Hover it to compare the
            provider and calculated amounts.
          </li>
          <li>
            A failed row shows <strong>why</strong>, not just that it failed: the failure column carries the error code
            and the recorded message. Every failure path classifies the exception before storing it, so a network
            timeout reads as a timeout against a named URL rather than an empty string — the condition that used to
            surface as a bare “Video generation failed”.
          </li>
          <li>
            Click a row to open <strong>Cost details</strong>: user or API key, operation totals, each upstream attempt
            (tokens, sources, provider IDs), and line items from{" "}
            <code>GET /api/admin/logs/&lt;id&gt;/cost-details</code>. Pre-ledger rows show only the legacy summary.
          </li>
          <li>
            For a failed request the modal opens with a <strong>Failure</strong> block: error code, upstream HTTP
            status, the message, the <strong>correlation ID</strong> (the same value tagged on this request&apos;s
            container log lines) and, for asynchronous media, the <strong>provider job ID</strong>. Those two are what
            turn a log row into something you can trace through the stack.
          </li>
          <li>
            Each attempt also shows the connection it went out on, quantity and unit, start and finish times, and{" "}
            <strong>Show raw payload</strong> — the provider&apos;s own response for that attempt, which is usually the
            only thing that explains an unexpected cost or a refusal. How long those payloads are kept is set on{" "}
            <a href="#admin-retention">Retention Policy</a>; the modal shows the current window next to the payload.
          </li>
          <li>
            <strong>Export</strong> downloads the current filtered set (including date range) as CSV via{" "}
            <code>GET /api/admin/logs/export</code>, with the failure columns alongside the billing ones. Inside Cost
            details, <strong>Export</strong> downloads that one request plus its ledger rows — including each
            attempt&apos;s raw provider payload — via <code>GET /api/admin/logs/&lt;id&gt;/export</code>. What you can
            read on screen is what you get in the file.
          </li>
          <li>
            <strong>Clear All Logs</strong> — write-gated, multi-step confirm.
          </li>
        </ul>
        <Note>
          Clearing request logs does not erase the cost ledger. Accounting entries are retained so budget totals and
          reconciliation adjustments remain auditable.
        </Note>
        <p>
          Deep links from Operations (for example filtered by model) are supported via query parameters. Export and
          cost-details respect the active filters, including <code>api_key_id</code> when scoped to a gateway key.
        </p>
        <Note>
          End users see a narrower version of this modal on their own chat messages (the info button on an assistant
          reply). They get the cost, the error code and the message; the raw provider payload, the connection, the
          correlation ID, the provider job ID and the recorded source IP are withheld — those answer an
          operator&apos;s questions, not the account holder&apos;s.
        </Note>
      </>
    ),
  },
  {
    id: "admin-activity-logs",
    title: "Admin Logs",
    group: "Data & reports",
    content: (
      <>
        <h2>Admin Logs</h2>
        <p>
          Path: <code>/admin/admin-logs</code>. The administrative audit trails in one view: who took an action, when,
          from which IP, against which resource, and what the action recorded about itself — across the security
          trail, the seven domain trails (Agents, Agent tools, Knowledge, Governance, Projects, API keys, Provider
          connections) and Sign-in activity. The <strong>Trail</strong> picker narrows the view to one of them; the
          default is all.
        </p>
        <p>
          Sign-in rows appear here so that &ldquo;everything that happened&rdquo; still includes who signed in, but
          the <strong>administrator</strong> column on those rows is the account the sign-in concerns — the person
          who signed in, or the name someone failed to sign in as — and the detail carries the reason, method and
          scope. Filtering by outcome, reason or address, and exporting, is what the dedicated Sign-in Activity page
          is for.
        </p>
        <Note>
          Not the same thing as <a href="#admin-logs">API Logs</a>, despite the neighbouring names. API Logs answers
          &ldquo;what did this request cost and why did it fail&rdquo;. Admin Logs answers &ldquo;who changed
          this&rdquo;. They share a menu permission (<code>api_logs</code>) but nothing else.
        </Note>
        <ul>
          <li>
            Columns: time (in your browser&apos;s timezone), trail, administrator, source IP, action (with the outcome
            where a trail records one), resource, and whether detail was recorded. Click a row for the full detail.
          </li>
          <li>
            Filters: trail, administrator, action, resource type and a date range. The three comboboxes are populated
            from the values actually present in the selected trail(s), so an empty list means nothing of that kind
            has been recorded yet.
            Filters apply on <strong>Filter</strong>, not on every keystroke — the same contract as API Logs.
          </li>
          <li>
            Paging is <strong>Previous</strong>/<strong>Next</strong> over 100 rows, ordered newest first. There is no
            total count: the table has no bound on its size and counting it on every page view would be the most
            expensive query on the page.
          </li>
          <li>
            The detail column distinguishes three states — <strong>View</strong> (detail was recorded),{" "}
            <strong>Aged out</strong> (it was recorded and retention has since blanked it), and{" "}
            <strong>—</strong> (the action recorded none). Those are different answers and the page does not blur them.
          </li>
        </ul>
        <h3>The administrator name is a copy, not a join</h3>
        <p>
          Each security row stores the administrator&apos;s username and email as they were at the time of the action,
          alongside the user id. Permanently deleting an account empties its row rather than removing it — four append-only audit
          tables reference it — but the name and address are cleared, so a trail that only referenced the id would still
          lose the answer to &ldquo;who&rdquo; the moment the account was purged.
          Security rows written before this page shipped, and every row of the seven domain trails, carry only the
          id. For those the name is looked up live against the account — including a soft-deleted one, so a disabled administrator is still named — and only a{" "}
          <em>permanently</em> deleted account leaves nothing but the id to show. Filtering by an administrator matches
          both kinds of row, so a name you can read in the table is always a name you can filter by.
        </p>
        <h3>What is and is not in the trail</h3>
        <p>
          The trail covers the actions that were instrumented as security-sensitive: <strong>role and privilege
          changes</strong>, recorded with the roles held before and after; <strong>sign-ins</strong> — success, failure
          with the reason, and logout, each with the resolved client address; TLS certificate upload, activation and
          deletion; admin IP allowlist changes; connection and gateway API key deletion; model access changes; password
          resets and administrative 2FA disable; user soft delete, restore and permanent deletion, singly and in bulk;
          clearing all media or all request logs; retention window changes; SMTP settings changes (which fields
          changed, whether the password was changed or removed — never the password); and rejected SAML responses.
        </p>
        <p>
          It is <strong>not</strong> a record of every administrative change, and the page does not pretend otherwise:
          plans, groups and identity-provider configuration, among others, are not yet instrumented.
          The seven domain trails each keep their own append-only table (the governance chain is hash-linked and is
          never written to by this page); the view reads them through one normalised projection and never writes to
          any of them. Only the security trail is subject to the retention windows below — the domain trails keep
          their own rules on their own pages.
        </p>
        <Warn>
          Read the absence of an entry as &ldquo;this action is not instrumented&rdquo;, not as &ldquo;this did not
          happen&rdquo;. The source IP is the address the application saw, which behind a proxy is only as trustworthy
          as the proxy configuration described under <a href="#hardening">Production hardening</a>.
        </Warn>
        <h3>Retention</h3>
        <p>
          Two windows, both on <a href="#admin-retention">Retention Policy</a>: detail is blanked after the shorter one
          (default 90 days) and the event itself is deleted after the longer one (default 365). A nightly job applies
          them and writes what it removed into the hash-chained governance audit, which it never prunes — a retention
          pass that destroys evidence has to leave evidence that it ran, somewhere it cannot reach.
        </p>
        <p>
          The trail is deliberately not hash-chained itself. Pruning any row of a hash chain makes every later row fail
          verification, so a table that must be prunable cannot also be a chain; the chain lives in the governance
          audit, which is never pruned.
        </p>
        <h3>API</h3>
        <ul>
          <li>
            <code>GET /api/admin/admin-logs</code> — <code>source</code> (<code>all</code>, or one of{" "}
            <code>security</code>, <code>agents</code>, <code>tools</code>, <code>knowledge</code>,{" "}
            <code>governance</code>, <code>projects</code>, <code>api_keys</code>, <code>connections</code>,{" "}
            <code>authentication</code>; omitted means <code>security</code>, so earlier callers see what they always saw), <code>limit</code> (≤500),{" "}
            <code>offset</code>, <code>actor</code>, <code>action</code>, <code>resource_type</code>,{" "}
            <code>start_date</code>, <code>end_date</code> (<code>YYYY-MM-DD</code>). Returns <code>items</code>{" "}
            (each with its <code>source</code>), <code>limit</code>, <code>offset</code> and <code>has_more</code>.
          </li>
          <li>
            <code>GET /api/admin/admin-logs/filter-options</code> — the distinct actions, resource types and
            administrators behind the comboboxes, scoped by the same <code>source</code>.
          </li>
          <li>
            <code>PATCH /api/admin/storage/admin-log-settings</code> — the two retention windows.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "admin-sign-in-activity",
    title: "Sign-in Activity",
    group: "Data & reports",
    content: (
      <>
        <h2>Sign-in Activity</h2>
        <p>
          Path: <code>/admin/sign-in-activity</code>. Every sign-in, failed attempt, sign-out and revoked session,
          with the account it concerns, the time, the address it came from, the method (local, LDAP, SAML, OIDC), the
          outcome and — when it failed — the reason, as a stable code plus the provider&apos;s own message when one
          was recorded. This is the page for &ldquo;who signed in from where&rdquo;, &ldquo;how many failed attempts
          did this account see last night&rdquo; and &ldquo;which accounts did this address try&rdquo;.
        </p>
        <Note>
          Reach a single account&apos;s history from <a href="#admin-users">Users</a> → row actions →{" "}
          <strong>Sign-in activity</strong>. The page opens filtered to that account
          (<code>?user=&lt;id&gt;</code>) with an <strong>Open user</strong> link back.
        </Note>
        <ul>
          <li>
            Columns: time (in your browser&apos;s timezone), user, event, outcome, method, IP, reason. The outcome
            badge is green for a sign-in that worked, red for one that did not (including a rate-limited attempt), and
            grey for a sign-out or revocation, which is neither. Click a row for every recorded fact, including the
            user agent, session id and correlation id, and the account as it is <em>now</em> beside the name as it
            was then.
          </li>
          <li>
            Events: <strong>Signed in</strong>, <strong>Sign-in failed</strong> (with a reason such as wrong password,
            no such account, account deactivated, two-factor code rejected, directory unreachable, SAML/OIDC
            rejected), <strong>Rate limited</strong>, <strong>Signed out</strong>, <strong>Account created</strong>{" "}
            and <strong>Sign-up failed</strong> (<a href="#admin-authentication">email sign-up</a>, with a reason such
            as a domain that is not allowed, an address already in use, a wrong or expired code, or a taken username),{" "}
            <strong>Password reset by email</strong> and <strong>Password reset failed</strong>, and{" "}
            <strong>Sessions revoked</strong> — a sign-out the person did not perform, caused by a password change,
            an administrator&apos;s password reset, a password reset by email, two-factor being disabled, or the
            account being deactivated or deleted. Rows imported from the earlier audit trail are marked <em>imported</em>; their reason may read
            &ldquo;not recorded&rdquo; where retention had already cleared it.
          </li>
          <li>
            A sign-out in this product ends <em>every</em> session for the account, on every device, so the page never
            pairs a sign-in with a sign-out as a duration — that number would be fiction.
          </li>
          <li>
            Accounts that sign in through SAML or OIDC sign out at the identity provider. That sign-out is recorded in
            the provider&apos;s own log, not here; the detail view says so for those accounts.
          </li>
          <li>
            Filters: username prefix, event, outcome, reason, method, IP address and a date range; they apply on{" "}
            <strong>Filter</strong>. The combobox values are the fixed catalogue the server records, not a scan of the
            table. Paging is <strong>Previous</strong>/<strong>Next</strong> over 100 rows, newest first.
          </li>
          <li>
            <strong>Export CSV</strong> downloads the rows the current filters show — UTF-8 with a byte-order mark so
            spreadsheets open it correctly, capped at 50,000 rows with a notice when the cap was hit. Because the
            file holds usernames and addresses, every export is written to <a href="#admin-activity-logs">Admin Logs</a>{" "}
            as <code>sign_in_activity_exported</code> with the filter and the row count.
          </li>
          <li>
            Retention: one window over the whole row (default 365 days, floor 90), set on{" "}
            <a href="#admin-retention">Retention Policy</a>. Nothing on a sign-in event is cleared early.
          </li>
          <li>
            <strong>Alerts.</strong> Every five minutes the platform reads the last fifteen minutes of failures. Ten
            or more failed attempts against one account name, or five or more distinct account names tried from one
            address, write a <code>suspicious_sign_in_pattern</code> event to{" "}
            <a href="#admin-activity-logs">Admin Logs</a> and e-mail every active Super Admin who has an address
            (when SMTP is configured; without it the event is still recorded). Each pattern is raised at most once an
            hour per account or address. <strong>Nobody is locked out</strong>: the login rate limiter already slows
            the attacker, and a lockout would let anyone lock the real owner out with nothing but their username.
          </li>
          <li>
            Access: Super Admin and Read Only Super Admin. The menu has its own permission key
            (<code>sign_in_activity</code>) rather than sharing <code>api_logs</code>, because sign-in history is
            personal data about every account. Sign-in rows also appear in Admin Logs under the{" "}
            <em>Sign-in activity</em> trail so a single timeline still shows them.
          </li>
        </ul>
        <h3>Where the address comes from</h3>
        <p>
          The IP is the client address the platform resolved for the request: the connecting address, or the
          forwarded address when the connection came through a proxy listed in <code>TRUSTED_PROXY_CIDRS</code>. If
          every row shows the same address, that is the reverse proxy — add its network to the trusted list.
        </p>
        <h3>API</h3>
        <ul>
          <li>
            <code>GET /api/admin/sign-in-activity</code> — <code>limit</code> (≤500), <code>offset</code>,{" "}
            <code>user_id</code>, <code>username</code> (prefix), <code>event_type</code>, <code>outcome</code>,{" "}
            <code>reason_code</code>, <code>auth_method</code>, <code>ip</code>, <code>start_date</code>,{" "}
            <code>end_date</code> (<code>YYYY-MM-DD</code>). An unknown catalogue value is a 400.
          </li>
          <li>
            <code>GET /api/admin/sign-in-activity/{"{id}"}</code> — one event with the account as it is now.
          </li>
          <li>
            <code>GET /api/admin/sign-in-activity/filter-options</code> — the catalogue behind the comboboxes.
          </li>
          <li>
            <code>GET /api/admin/sign-in-activity/export.csv</code> — the same filters; <code>X-Truncated</code> and{" "}
            <code>X-Row-Count</code> headers.
          </li>
          <li>
            <code>PATCH /api/admin/storage/sign-in-activity-settings</code> — the retention window.
          </li>
        </ul>
      </>
    ),
  },

  // ── End users ─────────────────────────────────────────────────────────────
  {
    id: "user-panel",
    title: "User panel",
    group: "End users",
    content: (
      <>
        <h2>User panel</h2>
        <p>
          Employees use <code>/app</code>: Chat, Projects, Media, Activity, Support, and the User Manual. Admins with panel
          access can open the same Chat/Media experiences from the admin sidebar shortcuts, plus the full admin menus.
        </p>
        <p>
          Document every end-user capability in the <strong>User Manual</strong> — do not duplicate the full chat guide
          here. Link: <code>/app/manual</code>.
        </p>
        <ul>
          <li>Chat with enabled models, tools, voice, images, private mode, export.</li>
          <li>Projects: shared workspaces, rooms vs chats, membership, resources, and project media.</li>
          <li>Media library with quota and optional personal cleanup schedule.</li>
          <li>Personal Activity with CSV/PDF export.</li>
          <li>
            Support: tickets to the administrators, with screenshots, answered in <a href="#admin-tickets">Tickets</a>.
          </li>
          <li>Settings: theme, font, voice language, chat import/export, password/2FA.</li>
          <li>
            Optional <strong>Windows desktop app</strong>: Chat, voice <strong>Call</strong>, workspace code saves — see{" "}
            <a href="#admin-desktop-app">Desktop app</a> and the User Manual section{" "}
            <a href="/app/manual#desktop-install">Install &amp; connect (Windows)</a>.
          </li>
        </ul>
      </>
    ),
  },

  {
    id: "installable-app",
    title: "Installable app (PWA)",
    group: "End users",
    content: (
      <>
        <h2>Installable app (PWA)</h2>
        <p>
          Users can install Alpharouter on Android, iPhone and iPad (and from Chrome or Edge on a desktop). The installed
          app is the same web UI, opened full screen from its own icon; the API, the <code>/v1</code> gateway, uploads,
          streaming and media work exactly as in a browser. The User Manual explains installing to end users. The separate{" "}
          <strong>Windows desktop client</strong> (Tauri) is not a PWA: it is a Chat/Call shell documented under{" "}
          <a href="#admin-desktop-app">Desktop app</a>.
        </p>
        <h3>Requirements</h3>
        <ul>
          <li>
            <strong>HTTPS with a valid certificate</strong> on the address users open. Over plain HTTP (for example{" "}
            <code>http://host:8080</code>) Alpharouter stays an ordinary website: no install offer, nothing breaks.
          </li>
          <li>
            A proxy in front of Alpharouter must pass <code>Cache-Control</code> through unchanged. The server sends{" "}
            <code>no-cache</code> for <code>index.html</code>, <code>/sw.js</code> and the manifest, and a one-year{" "}
            <code>immutable</code> cache for <code>/assets/*</code>, whose names are content hashes.
          </li>
          <li>
            If you set an enforced <code>CONTENT_SECURITY_POLICY</code>, keep <code>worker-src &apos;self&apos;</code> and{" "}
            <code>manifest-src &apos;self&apos;</code> in it. The default report-only policy already has both.
          </li>
        </ul>
        <h3>Switches</h3>
        <p>
          Both are in <code>.env</code>, on by default, and applied on restart. An upgrade adds any missing key as{" "}
          <code>true</code> and never changes a value you set.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Setting</th>
              <th>Effect</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>PWA_INSTALL_PROMPT_ENABLED</code>
              </td>
              <td>
                The suggestion on phones and tablets to install the app. <code>false</code> stops it; &quot;Install
                app&quot; in the profile menu stays.
              </td>
            </tr>
            <tr>
              <td>
                <code>PWA_SERVICE_WORKER_ENABLED</code>
              </td>
              <td>
                The service worker. It caches one page, <code>offline.html</code>, and answers only page loads of app
                routes: it shows that page when the server cannot be reached or a proxy answers 502, 503 or 504. It never
                handles API calls, streams, uploads, media or SSO callbacks. <code>false</code> retires it on every device
                the next time the app is opened (the kill switch).
              </td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>Upgrades, rollback and moves</h3>
        <ul>
          <li>Upgrades need nothing: the new version arrives with the next launch, and a long-open app offers a reload.</li>
          <li>
            To remove the PWA code, first run one release with <code>PWA_SERVICE_WORKER_ENABLED=false</code> so installed
            copies retire themselves; a service worker registration otherwise never expires.
          </li>
          <li>
            An installed app belongs to its address. After a hostname or port change the old icon shows the
            &quot;can&apos;t reach&quot; page; users install again from the new address.
          </li>
        </ul>
        <Note>
          Single sign-on inside an app installed on an iPhone depends on the identity provider. Test it on a device; if
          it does not finish there, iPhone users can sign in with SSO in Safari instead.
        </Note>
      </>
    ),
  },

  // ── Platform API & Billing ────────────────────────────────────────────────
  {
    id: "platform-api",
    title: "Platform API (/v1)",
    group: "Platform API",
    content: (
      <>
        <h2>Platform API (/v1)</h2>
        <p>
          Streaming-first OpenAI-style gateway for external tools (IDEs, scripts, Open WebUI, automation). No CSRF —
          authenticate with a Bearer key only. Chat completions require <code>stream=true</code>; non-stream chat is
          rejected.
        </p>
        <DocsTable>
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>GET /v1/models</code>
              </td>
              <td>
                Enabled catalog models after connection allowlist, owner ACL, and model allowlist (gateway keys)
              </td>
            </tr>
            <tr>
              <td>
                <code>POST /v1/chat/completions</code>
              </td>
              <td>Streaming SSE (stream required)</td>
            </tr>
            <tr>
              <td>
                <code>POST /v1/embeddings</code>
              </td>
              <td>Embeddings proxy</td>
            </tr>
          </tbody>
        </DocsTable>
        <h3>Authentication modes</h3>
        <ul>
          <li>
            <strong>Alpharouter gateway API key</strong> — debits the key&apos;s period credit pool (not the owner&apos;s
            personal budget). Optional connection and model allowlists further restrict which providers and catalog
            entries appear. Owner controls Private-model ACL inheritance.
          </li>
          <li>
            <strong>User API key</strong> — debits that user’s monthly budget; user must be active.
          </li>
          <li>
            <strong>Gateway master key</strong> — maps to a fixed <code>gateway-service</code> account (no{" "}
            <code>body.user</code> impersonation). Treat as a high-privilege secret; assign that account a budget plan
            or requests receive 402.
          </li>
        </ul>
        <Code>{`curl -sS "$ALPHA_ROUTER_BASE/v1/models" \\
  -H "Authorization: Bearer $ALPHA_ROUTER_API_KEY"`}</Code>
        <p>
          Point OpenAI-compatible clients at your Alpharouter base URL (for example{" "}
          <code>https://alpha-router.example.com/v1</code>) and use an Alpharouter-issued key as the API key.
        </p>
      </>
    ),
  },
  {
    id: "budget-pricing",
    title: "Budget & pricing",
    group: "Billing",
    content: (
      <>
        <h2>Budget &amp; pricing</h2>
        <h3>Pricing</h3>
        <p>
          Model prices come from provider sync (normalized to USD per 1K tokens where possible). Alpharouter does not
          apply a markup in the catalog. Billing prefers a provider-reported request charge, then provider
          catalog/configured contract pricing, and finally a LiteLLM estimate. A request that cannot be priced is marked{" "}
          <strong>Unpriced</strong>; missing cost data is never presented as a confirmed zero.
        </p>
        <h3>Monthly user budgets</h3>
        <p>
          Resolved from plan assignment (user → group → department). Before a paid request, Alpharouter places a{" "}
          <strong>reservation</strong> (hold) against <code>budget_reserved_usd</code> using the same catalog/contract
          quote that later bills the request (plus a small buffer). After completion it{" "}
          <strong>settles</strong> the actual cost into <code>budget_used_usd</code> and releases the hold. Remaining
          budget is <code>cap − used − reserved</code>. Stale holds expire via a background sweeper.
        </p>
        <h3>What counts</h3>
        <ul>
          <li>Every chat/embedding/image provider attempt, including retry, fallback, tool loop, and code loop iterations</li>
          <li>Automatic title generation, prompt enhancement/translation, and transcription</li>
          <li>
            Web search/fetch requests; metered units such as request, credit, second, character, or image are supported
          </li>
          <li>User API key traffic on <code>/v1</code> and gateway key traffic against the key’s credit limit</li>
          <li>
            <strong>Knowledge index builds</strong>, recorded against the platform itself: the rows carry the username{" "}
            <code>platform</code>, no user or key, source <code>knowledge</code> and app <code>knowledge_index</code>.
            A build spans every document in a release on behalf of everyone the base is shared with, so the spend is
            made visible and priced from the embedding model&apos;s catalog rate without being charged to anybody&apos;s
            budget. Filter API Logs by user <code>platform</code> to see what indexing costs.
          </li>
        </ul>
        <Note>
          Provider errors can still be billable. Failed attempts are retained as events; when the provider exposes no
          charge, the event remains Unpriced instead of silently assuming it was free.
        </Note>
        <h3>Resets</h3>
        <p>
          Monthly user budgets reset on a schedule (first of month). Gateway key credits reset according to each key’s
          daily/weekly/monthly setting. Admins can force a per-user budget reset from the Users page.
        </p>
      </>
    ),
  },
  {
    id: "cost-accounting",
    title: "Cost accounting & reconciliation",
    group: "Billing",
    content: (
      <>
        <h2>Cost accounting &amp; reconciliation</h2>
        <p>
          Alpharouter uses a provider-agnostic usage ledger. A user action is a <code>UsageOperation</code>; every real
          upstream attempt is a <code>UsageEvent</code>; normalized quantities and unit prices are{" "}
          <code>CostLineItem</code> records; and the amount applied to a user budget or gateway key is an immutable{" "}
          <code>LedgerEntry</code>. Provider corrections create adjustment entries instead of rewriting history.
        </p>
        <p>
          Ledger entries themselves are immutable. Reconciliation may append an adjustment and update the event/request
          summary fields so the latest authoritative total is visible in API Logs. Original line items remain as they
          were calculated at capture time.
        </p>
        <h3>Cost-source precedence</h3>
        <ol>
          <li>
            <strong>Provider / Reconciled</strong> — a per-request charge returned by the provider or fetched later from
            its usage API.
          </li>
          <li>
            <strong>Catalog / Configured</strong> — the provider model catalog or an explicit contract rate for metered
            services.
          </li>
          <li>
            <strong>Estimated</strong> — LiteLLM model pricing when neither source above is available.
          </li>
          <li>
            <strong>Unpriced</strong> — usage is retained but no confirmed amount is added to the displayed total.
          </li>
        </ol>
        <p>
          LiteLLM remains the transport, usage normalizer, token counter, and final estimation fallback. It is not the
          accounting ledger and its estimates are not labelled as provider-confirmed charges.
        </p>
        <h3>Configured rates for credit/request-based providers</h3>
        <p>
          For services such as web search, audio, or external tools that do not return USD cost, create a versioned rate
          through <code>POST /api/admin/cost-accounting/pricing</code>. Supported units include{" "}
          <code>request</code>, <code>credit</code>, <code>second</code>, <code>minute</code>,{" "}
          <code>character</code>, and <code>image</code>. New rates expire the previous active rate; past events keep
          their original <code>PricingSnapshot</code>.
        </p>
        <p>
          Web search emits <code>service_type=web_search</code> with <code>provider_type</code> set to the service
          that answered (<code>brave</code>, <code>tavily</code>, <code>google_pse</code>, <code>searxng</code>,{" "}
          <code>duckduckgo</code>) and <code>model_id</code> to <code>&lt;service&gt;-search</code>, priced by the
          search connection&apos;s own price per request; direct URL fetch emits{" "}
          <code>provider_type=direct_http</code> and <code>service_type=web_fetch</code>. Both use the{" "}
          <code>request</code> unit unless the provider response exposes a more specific metered unit.
        </p>
        <Code>{`curl -X POST "$ALPHA_ROUTER_BASE/api/admin/cost-accounting/pricing" \\
  -H "Content-Type: application/json" \\
  -H "Cookie: $SESSION_COOKIE=$SESSION_VALUE; $CSRF_COOKIE=$CSRF_TOKEN" \\
  -H "X-CSRF-Token: $CSRF_TOKEN" \\
  -d '{
    "provider_type": "duckduckgo",
    "service_type": "web_search",
    "model_id": "duckduckgo-search",
    "unit": "request",
    "unit_price_usd": 0.008,
    "source": "contract"
  }'`}</Code>
        <h3>Reconciliation</h3>
        <p>
          Registered provider adapters periodically fetch final request charges and post signed ledger adjustments.
          Built-in adapters:
        </p>
        <ul>
          <li>
            <strong>OpenRouter</strong> — <code>GET /generation?id=…</code> returns the per-request{" "}
            <code>total_cost</code>.
          </li>
          <li>
            <strong>OpenAI</strong> — for Responses IDs (<code>resp_*</code>), Alpharouter retrieves{" "}
            <code>/v1/responses/&lt;id&gt;</code>. If the payload includes a USD charge it is used; otherwise the
            provider&apos;s authoritative token usage is re-quoted against the local model catalog. Chat Completions IDs
            (<code>chatcmpl-*</code>) cannot be retrieved from OpenAI, so they stay unmatched until you post a manual
            reconciliation. OpenAI&apos;s organization Costs API is aggregate-only and is not used for per-event
            matching.
          </li>
        </ul>
        <p>
          Configure automatic runs with <code>COST_RECONCILIATION_ENABLED</code>,{" "}
          <code>COST_RECONCILIATION_INTERVAL_MINUTES</code>, and <code>COST_RECONCILIATION_BATCH_SIZE</code>. An admin
          can also trigger one connection with <code>POST /api/admin/cost-accounting/reconcile/provider</code>.
        </p>
        <p>
          Providers without an automatic adapter can submit authoritative event costs to{" "}
          <code>POST /api/admin/cost-accounting/reconcile</code>. Each item contains a usage-event ID and the actual USD
          charge. The operation, request log, user/key counter, and reconciliation run are updated in one transaction.
        </p>
        <h3>Audit and diagnostics</h3>
        <ul>
          <li>
            <code>GET /api/admin/cost-accounting/summary</code> — ledger totals by source/confidence, unpriced count,
            legacy pre-ledger spend, ledger start timestamp, and recent reconciliation runs.
          </li>
          <li>
            <code>GET /api/admin/logs/&lt;id&gt;/cost-details</code> — attempts, tokens, provider IDs, line items, and
            pricing sources for one request.
          </li>
          <li>
            <code>GET /api/admin/cost-accounting/pricing</code> — configured-rate history and effective windows.
          </li>
        </ul>
        <Warn>
          No library can guarantee exact USD cost when a provider supplies neither a request charge, a billable usage
          unit, nor invoice/usage reconciliation data. Treat Unpriced events as an operational alert and add a provider
          adapter or configured contract rate.
        </Warn>
      </>
    ),
  },
  {
    id: "schedulers",
    title: "Background jobs",
    group: "Billing",
    content: (
      <>
        <h2>Background jobs</h2>
        <p>APScheduler jobs inside the Alpharouter process include (among others):</p>
        <ul>
          <li>Model sync due-check (interval)</li>
          <li>Monthly budget reset</li>
          <li>Budget reservation expiry</li>
          <li>Provider cost reconciliation for registered adapters</li>
          <li>Media and chat retention cleanup (cron from Retention Policy)</li>
          <li>Raw provider payload retention for API Logs (daily, shortly after the chat cleanup)</li>
          <li>Administrative audit retention for Admin Logs (daily 04:25 server time; records the run in the governance chain)</li>
          <li>Per-user media cleanup schedules</li>
          <li>System metrics snapshots</li>
          <li>Chat session stats reconcile</li>
          <li>Code Interpreter compatibility probes for due models (interval, small claimed batches)</li>
          <li>Auth directory sync schedules (when configured)</li>
          <li>Scheduled reports (checked every minute; each schedule runs at its own time)</li>
          <li>
            Support ticket lifecycle, <code>ticket_lifecycle</code> (every 15 minutes: auto-close, closing resolved
            tickets after the reopen window, unassigning people who can no longer work tickets)
          </li>
          <li>Support ticket retention, <code>ticket_retention</code> (daily 04:50 server time)</li>
          <li>
            Exchange mail, <code>mail_needs_action</code> (every minute; each connection checked every few minutes for
            emails that need action) and <code>mail_retention</code> (daily 04:55 server time)
          </li>
        </ul>
      </>
    ),
  },

  // ── Legal ─────────────────────────────────────────────────────────────────
  {
    id: "copyright",
    title: "Copyright & licensing",
    group: "Legal",
    content: (
      <>
        <h2>Copyright &amp; licensing</h2>
        <p>Copyright © 2026 {TRADEMARK_OWNER}.</p>

        <h3>The source code</h3>
        <p>
          {PRODUCT_NAME_MARKED} is licensed under the MIT License; the full text ships as <code>LICENSE</code> in the
          repository and is the authoritative version. Use, modification and redistribution are permitted, commercially
          included. If you redistribute {PRODUCT_NAME_MARKED} — modified or not, as source or inside an image — keep the
          copyright notice and the licence text with it. That is the whole obligation.
        </p>
        <p>
          The name and the logos are not part of it. They are licensed separately; see{" "}
          <a href="#trademarks">Trademarks</a>.
        </p>

        <h3>Third-party components</h3>
        <p>
          A deployment runs software {PRODUCT_NAME_MARKED} neither owns nor relicenses: PostgreSQL, Redis, Qdrant,
          SeaweedFS, nginx, ClamAV, and the Python and JavaScript dependencies declared in <code>requirements.txt</code>{" "}
          and <code>package.json</code>. Each keeps its own licence and some are copyleft — ClamAV is GPL.
        </p>
        <p>
          They run as their own processes and containers rather than being linked into {PRODUCT_NAME_MARKED}, so
          operating the stack puts no licence obligation on code you write against it. Redistributing a modified build
          of one of those components is governed by that component&apos;s licence, not by this one.
        </p>

        <h3>Your data, and what the models produce</h3>
        <p>
          Prompts, uploaded documents, and the images, video and audio generated through the platform belong to your
          organization. {PRODUCT_NAME_MARKED} claims nothing in them and sends nothing anywhere except to the providers
          you configure.
        </p>
        <p>
          What a given model may be asked to produce, and how its output may be used, is governed by your agreement
          with that provider. {PRODUCT_NAME_MARKED} routes the request and records the cost; it does not grant those
          rights and cannot widen them.
        </p>

        <p>
          Contact: <a href="mailto:Majid.Arasskhani@gmail.com">Majid.Arasskhani@gmail.com</a>
        </p>
        <Note>
          This section describes the licence in plain terms so an operator knows what to check. It is a summary, not
          legal advice, and <code>LICENSE</code> and <code>TRADEMARK.md</code> govern where they differ.
        </Note>
      </>
    ),
  },
  {
    id: "trademarks",
    title: "Trademarks",
    group: "Legal",
    content: (
      <>
        <h2>Trademarks</h2>
        <p>
          {PRODUCT_NAME_MARKED}, Alpha Router, AlphaRouter and the product logos (the <strong>Marks</strong>) are
          trademarks of {TRADEMARK_OWNER}. The MIT License covers the source code only and grants no right to the
          Marks. <code>TRADEMARK.md</code> in the repository is the policy of record; this is the short version.
        </p>
        <h3>Running it, and talking about it</h3>
        <p>
          Deploying {PRODUCT_NAME_MARKED} inside your organization needs no permission and no branding change. You may
          say you run it, that a tool is compatible with it, or that something is based on it, and you may name it in
          documentation, reviews and academic work — as long as the statement is accurate and does not imply the
          project endorses you.
        </p>
        <h3>Forking it</h3>
        <p>
          <strong>A fork you publish has to carry its own name and its own visual identity</strong> — the Marks stay
          with this project and are not yours to take. That covers a variant as much as a copy: a changed spelling,
          an added or dropped word, a translation, a recoloured or redrawn logo, a lockup that keeps the letter-A
          mark. A name that is confusingly similar is the same infringement as the name itself. The same rule applies
          to naming a distribution, a hosted service or a competing product, and to registering a domain, social
          handle, package name or organization that suggests an official project.
        </p>
        <p>
          <strong>Renaming it does not make it yours.</strong> Changing the branding is a licensing requirement, not a
          transfer of authorship: the copyright notice and the licence text travel with the code whether or not the
          name goes with them, and that is the one obligation MIT imposes. So a fork may not present{" "}
          {PRODUCT_NAME_MARKED} as its own original work, strip the attribution in order to do so, or describe itself
          as written from scratch. Naming the project it derives from is expected and permitted; erasing it is not.
        </p>
        <p>
          The mirror image is equally out: shipping a modified build that still looks like the official product, or
          removing the Marks so a modified build can be passed off as the official release.
        </p>
        <Note>
          Rebranding a fork is a licensing requirement, not a courtesy — and it is also what keeps your users from
          filing your bugs against this project. For an official partnership or an approved distribution, ask:{" "}
          <a href="mailto:Majid.Arasskhani@gmail.com">Majid.Arasskhani@gmail.com</a>.
        </Note>
      </>
    ),
  },
];
