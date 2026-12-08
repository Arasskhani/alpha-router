/** True when the Windows (or other) desktop shell loads chat in a simplified UI. */

const STORAGE_KEY = "alpharouter:desktop-shell";

export function isDesktopShell(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (navigator.userAgent.includes("AlpharouterDesktop")) {
      localStorage.setItem(STORAGE_KEY, "1");
      return true;
    }
  } catch {
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("desktop") === "1") {
      localStorage.setItem(STORAGE_KEY, "1");
      return true;
    }
  } catch {
  }
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function desktopChatPath(): string {
  return "/app/chat?desktop=1";
}

export function desktopCallPath(): string {
  return "/app/call?desktop=1";
}

/** Append `desktop=1` so the shell stays in desktop mode when navigating. */
export function withDesktopQuery(to: string): string {
  if (!isDesktopShell()) return to;
  if (/[?&]desktop=1(?:&|$)/.test(to)) return to;
  const hashIdx = to.indexOf("#");
  const path = hashIdx >= 0 ? to.slice(0, hashIdx) : to;
  const hash = hashIdx >= 0 ? to.slice(hashIdx) : "";
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}desktop=1${hash}`;
}

/** SPA routes the desktop client may open (full user panel; not Administration). */
export function isDesktopAllowedPath(pathname: string): boolean {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === "/login" || path === "/desktop/connect" || path.startsWith("/extension/connect")) return true;
  if (path === "/app" || path.startsWith("/app/")) return true;
  if (path.startsWith("/admin")) return false;
  return false;
}