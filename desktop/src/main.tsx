import { invoke } from "@tauri-apps/api/core";
import "./styles.css";

type AppConfig = { server_base_url: string | null; workspace_path: string | null };

function normalizeBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error("Enter a full URL starting with http:// or https://");
  }
  return trimmed;
}

async function loadConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_config");
}

function root(): HTMLElement {
  const el = document.getElementById("root");
  if (!el) throw new Error("missing #root");
  return el;
}

function screen(title: string, body: HTMLElement) {
  const host = root();
  host.innerHTML = "";
  const shell = document.createElement("div");
  shell.className = "shell";
  const h1 = document.createElement("h1");
  h1.textContent = title;
  shell.append(h1, body);
  host.append(shell);
}

function chatDesktopUrl(base: string) {
  return `${base.replace(/\/+$/, "")}/app/chat?desktop=1`;
}

async function openServerApp(base: string, workspace: string | null) {
  await invoke("persist_config", {
    serverBaseUrl: base,
    workspacePath: workspace,
  });
  await invoke("navigate_app", { url: chatDesktopUrl(base) });
}

async function onboarding(cfg: AppConfig) {
  const form = document.createElement("form");
  form.className = "form";

  const label = document.createElement("label");
  label.textContent = "Alpharouter server address";
  const input = document.createElement("input");
  input.type = "url";
  input.placeholder = "http://localhost:8080";
  input.required = true;
  if (cfg.server_base_url) input.value = cfg.server_base_url;

  const folderLabel = document.createElement("label");
  folderLabel.textContent = "Folder for saved code";
  const folderRow = document.createElement("div");
  folderRow.className = "folder-row";
  const folderText = document.createElement("input");
  folderText.type = "text";
  folderText.readOnly = true;
  folderText.placeholder = "No folder selected";
  folderText.value = cfg.workspace_path ?? "";
  const folderBtn = document.createElement("button");
  folderBtn.type = "button";
  folderBtn.textContent = "Choose folder";
  folderRow.append(folderText, folderBtn);

  const hint = document.createElement("p");
  hint.className = "status";
  hint.textContent = "Voice calls need localhost or https. The microphone stays off on other http addresses.";

  const status = document.createElement("p");
  status.className = "status";
  const testBtn = document.createElement("button");
  testBtn.type = "button";
  testBtn.textContent = "Test connection";
  const goBtn = document.createElement("button");
  goBtn.type = "submit";
  goBtn.textContent = "Continue";
  form.append(label, input, folderLabel, folderRow, hint, testBtn, status, goBtn);

  let workspace = cfg.workspace_path;
  folderBtn.addEventListener("click", async () => {
    status.textContent = "Choose a folder…";
    try {
      const picked = await invoke<string | null>("pick_workspace_folder");
      if (picked) {
        workspace = picked;
        folderText.value = picked;
        status.textContent = "Folder selected.";
      } else {
        status.textContent = "No folder selected.";
      }
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  testBtn.addEventListener("click", async () => {
    status.textContent = "Testing…";
    try {
      const base = normalizeBase(input.value);
      const ok = await invoke<boolean>("health_check", { baseUrl: base });
      status.textContent = ok ? "Server is reachable." : "Unexpected health response.";
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.textContent = "Opening…";
    try {
      const base = normalizeBase(input.value);
      const ok = await invoke<boolean>("health_check", { baseUrl: base });
      if (!ok) throw new Error("Health check failed.");
      if (!workspace) throw new Error("Choose a folder for saved code.");
      await openServerApp(base, workspace);
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  screen("Welcome to Alpharouter", form);
}

function showFailure(err: unknown) {
  const status = document.createElement("p");
  status.className = "status";
  status.textContent = err instanceof Error ? err.message : String(err);
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Try again";
  retry.addEventListener("click", () => {
    void boot();
  });
  const body = document.createElement("div");
  body.className = "form";
  body.append(status, retry);
  screen("Alpharouter could not start", body);
}

async function boot() {
  root().innerHTML = '<div class="shell"><p class="status">Opening Alpharouter…</p></div>';
  try {
    const forced = await invoke<boolean>("consume_setup_request");
    const cfg = await loadConfig();
    const ready = !forced && Boolean(cfg.server_base_url) && Boolean(cfg.workspace_path);
    if (ready && cfg.server_base_url) {
      const ok = await invoke<boolean>("health_check", { baseUrl: cfg.server_base_url });
      if (ok) {
        await invoke("navigate_app", { url: chatDesktopUrl(cfg.server_base_url) });
        return;
      }
    }
    await onboarding(cfg);
  } catch (err) {
    showFailure(err);
  }
}

void boot();
