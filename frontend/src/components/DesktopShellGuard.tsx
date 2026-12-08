import { Navigate, useLocation } from "react-router-dom";
import { desktopChatPath, isDesktopAllowedPath, isDesktopShell } from "../lib/desktopApp";

/** Keeps the desktop client on user-panel routes; blocks Administration only. */
export default function DesktopShellGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  if (!isDesktopShell()) return <>{children}</>;
  if (isDesktopAllowedPath(location.pathname)) return <>{children}</>;
  if (location.pathname.startsWith("/admin")) {
    return <Navigate to={desktopChatPath()} replace />;
  }
  return <Navigate to={desktopChatPath()} replace />;
}