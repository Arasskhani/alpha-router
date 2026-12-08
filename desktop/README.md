# Alpharouter Desktop (Windows)

Tauri 2 client that loads your organisation's Alpharouter server (`/app`) with the same login and features as the web app, plus:

- **Dot** window (`open_dot_window`) for chat with desktop agent tools
- **Bridge** commands for screenshots, mouse/keyboard, workspace file I/O, and terminal runs
- **Connect** flow via `/desktop/connect` and `alpharouter://connected` (PKCE)

## Prerequisites

- Windows 10/11 with WebView2
- Rust stable toolchain and Node.js 20+
- A running Alpharouter server (e.g. `http://localhost:8080`)

## Develop

```bash
cd desktop
npm install
npm run tauri:dev
```

On first launch, enter the server base URL. The main window opens `{base}/app` with a persistent WebView2 profile (cookies).

## Build Windows installer (setup.exe)

End users should get the **NSIS setup** — a normal Windows install wizard (Start menu, Add/Remove Programs).

```powershell
# from repo root (recommended)
.\scripts\build-windows-installer.ps1
```

Or from `desktop/`:

```bash
npm run build:installer
```

| Artifact | Path | Use |
|----------|------|-----|
| **Setup.exe** | `src-tauri/target/release/bundle/nsis/*-setup.exe` | Give to users |
| MSI (optional) | `src-tauri/target/release/bundle/msi/*.msi` | IT / silent deploy |

User-facing steps (Persian): [INSTALL-fa.md](INSTALL-fa.md).

The bundle uses **per-machine** install (may prompt for Administrator) and embeds the **WebView2** bootstrapper when needed.

## Admin

Enable **Desktop App**, **Desktop Agent**, and **Desktop Control** under Admin → Chat Tools. Configure limits under Admin → Desktop App.

## Agent code

Rules shared with the browser extension live in [`packages/desktop-agent-core`](../packages/desktop-agent-core/).