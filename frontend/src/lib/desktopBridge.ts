/** Tauri IPC available when the chat page is loaded inside the Windows client. */

type TauriInternals = {
  invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
};

type DesktopConfig = {
  server_base_url: string | null;
  workspace_path: string | null;
};

function internals(): TauriInternals | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as Window & { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
  return bridge?.invoke ? bridge : null;
}

export function desktopBridgeAvailable(): boolean {
  return internals() != null;
}

export async function desktopInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const api = internals();
  if (!api) throw new Error("Desktop bridge is unavailable");
  return api.invoke<T>(cmd, args ?? {});
}

export function bridgeErrorText(err: unknown): string {
  if (typeof err === "string" && err.trim()) return err.trim();
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return "Something went wrong in the desktop app.";
}

const EXT_BY_LANGUAGE: Record<string, string> = {
  python: "py",
  py: "py",
  javascript: "js",
  js: "js",
  typescript: "ts",
  ts: "ts",
  tsx: "tsx",
  jsx: "jsx",
  rust: "rs",
  go: "go",
  html: "html",
  css: "css",
  json: "json",
  bash: "sh",
  sh: "sh",
  shell: "sh",
  powershell: "ps1",
  sql: "sql",
  java: "java",
  csharp: "cs",
  cpp: "cpp",
  c: "c",
};

export function suggestedCodeFilename(language?: string): string {
  const ext = EXT_BY_LANGUAGE[(language || "").trim().toLowerCase()] || "txt";
  return `snippet.${ext}`;
}

/** A single file name inside the workspace. Rejects paths and parent segments. */
export function safeWorkspaceFileName(raw: string): string | null {
  const name = raw.trim();
  if (!name || name === "." || name === ".." || name.includes("..")) return null;
  if (/[\\/]/.test(name)) return null;
  if (!/^[\p{L}\p{N}._\- ()]+$/u.test(name)) return null;
  return name;
}

export async function saveCodeToWorkspace(filename: string, content: string): Promise<void> {
  const safe = safeWorkspaceFileName(filename);
  if (!safe) throw new Error("Enter a file name without folders.");
  try {
    await desktopInvoke("workspace_write_file", { path: safe, content });
    return;
  } catch (err) {
    const message = bridgeErrorText(err).toLowerCase();
    if (!message.includes("no workspace")) throw err;
  }
  const folder = await desktopInvoke<string | null>("pick_workspace_folder");
  if (!folder) throw new Error("Choose a folder to save code.");
  const cfg = await desktopInvoke<DesktopConfig>("get_config");
  if (!cfg.server_base_url) throw new Error("Set the server address first.");
  await desktopInvoke("persist_config", {
    serverBaseUrl: cfg.server_base_url,
    workspacePath: folder,
  });
  await desktopInvoke("workspace_write_file", { path: safe, content });
}

export async function openDesktopSetup(): Promise<void> {
  await desktopInvoke("show_setup");
}
