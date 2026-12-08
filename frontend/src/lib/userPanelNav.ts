import { desktopCallPath, desktopChatPath, isDesktopShell, withDesktopQuery } from "./desktopApp";
import type { NavItem } from "../nav/types";
import { adminNavSections } from "../nav/adminNav";
import {
  filterAdminNavFromSession,
  firstAllowedAdminPath,
  type SessionRbac,
} from "./rbac";
import { MY_USAGE_AND_ACTIVITY_LABEL } from "./usageActivityLabel";

/** User panel left sidebar (non-admin accounts); drawn through userSidebarNavForSession. */
const USER_SIDEBAR_NAV: NavItem[] = [
  { to: "/app/chat", label: "Chat", icon: "chat" },
  { to: "/app/projects", label: "Projects", icon: "projects" },
  { to: "/app/media", label: "Media", icon: "media" },
  { to: "/app/my-activity", label: MY_USAGE_AND_ACTIVITY_LABEL, icon: "activity" },
  { to: "/app/support", label: "Support", icon: "headset", badge: "support", matchPrefix: true },
  { to: "/app/manual", label: "User Manual", icon: "manual" },
];

/** The web sections Feature Access can close for an account. */
export type WebSection = "chat" | "projects";

/** Everything Feature Access can close: the web sections, creating projects, the person's own API keys
 * and the browser extension. */
export type GovernedFeature = WebSection | "project_create" | "api_keys" | "extension";

const SECTION_PATHS: Record<WebSection, string> = { chat: "/app/chat", projects: "/app/projects" };

/** Any session shape: only its `features` block is read. */
type SectionSession = object | null | undefined;

/**
 * Whether this account may use what Feature Access governs (`/api/auth/session.features.chat`,
 * `.projects`, `.project_create`, `.api_keys`, `.extension`).
 * Missing means open: an older server does not send it.
 */
export function sectionEnabled(session: SectionSession, section: GovernedFeature): boolean {
  const features = (session as { features?: Record<string, unknown> | null } | null | undefined)?.features;
  return features?.[section] !== false;
}

const SUPPORT_PATH = "/app/support";

/** Whether Tickets is on (`/api/auth/session.features.support`); missing means on, for an older server. */
function supportEnabled(session: SectionSession): boolean {
  const features = (session as { features?: Record<string, unknown> | null } | null | undefined)?.features;
  return features?.support !== false;
}

/** The user sidebar without the sections Feature Access closed for this account. */
export function userSidebarNavForSession(session: SectionSession): NavItem[] {
  return USER_SIDEBAR_NAV.filter(
    (item) =>
      (Object.keys(SECTION_PATHS) as WebSection[]).every(
        (section) => SECTION_PATHS[section] !== item.to || sectionEnabled(session, section),
      ) && (item.to !== SUPPORT_PATH || supportEnabled(session)),
  );
}

/** Windows desktop: same user sidebar as the web, plus Call under Chat; no Administration. */
export function desktopSidebarNavForSession(session: SectionSession): NavItem[] {
  const items = userSidebarNavForSession(session).map((item) => ({
    ...item,
    to: withDesktopQuery(item.to),
  }));
  const callItem: NavItem = { to: desktopCallPath(), label: "Call", icon: "call" };
  const chatIdx = items.findIndex((item) => item.to.startsWith("/app/chat"));
  if (chatIdx >= 0) {
    const next = [...items];
    next.splice(chatIdx + 1, 0, callItem);
    return next;
  }
  return [
    { to: desktopChatPath(), label: "Chat", icon: "chat" },
    callItem,
    ...items,
  ];
}

/** Where a user starts: Chat when it is open, else the first section that is. */
export function userHomePath(session: SectionSession): string {
  if (isDesktopShell()) return desktopChatPath();
  return userSidebarNavForSession(session)[0]?.to ?? "/app/media";
}

/** True for `/app/projects/:id` and `/admin/projects/:id`, not the list or invite page. */
export function isProjectWorkspacePath(pathname: string): boolean {
  const path = pathname.replace(/\/$/, "") || "/";
  const match = path.match(/^\/(app|admin)\/projects\/([^/]+)$/);
  if (!match) return false;
  return match[2] !== "invite";
}

/** Topbar shortcuts, with the caller's first permitted admin page as the final item. */
export function topbarShortcutsForSession(session: SessionRbac | null): NavItem[] {
  if (isDesktopShell()) return [];
  const items = userSidebarNavForSession(session);
  if (!session?.is_admin_panel) return items;

  const adminNav = filterAdminNavFromSession(adminNavSections, session, session.role);
  const adminHome = firstAllowedAdminPath(adminNav);
  if (!adminHome.startsWith("/admin")) return items;

  items.push({ to: adminHome, label: "Administration", icon: "admin" });
  return items;
}

/** Routes allowed for disabled (read-only) users besides direct URL blocking. */
const USER_READ_ONLY_PATHS = [
  "/app/chat",
  "/app/projects",
  "/app/media",
  "/app/my-activity",
  "/app/support",
  "/app/connections",
  "/app/manual",
] as const;

export function isUserReadOnlyPath(pathname: string): boolean {
  const path = pathname.replace(/\/$/, "") || "/";
  return USER_READ_ONLY_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}
