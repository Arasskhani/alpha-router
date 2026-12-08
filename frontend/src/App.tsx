import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Suspense, lazy } from "react";
import HomeRedirect from "./components/HomeRedirect";
import SectionGate from "./components/SectionGate";
import { getCachedSession } from "./api";
import { desktopChatPath, isDesktopShell } from "./lib/desktopApp";
import { userHomePath } from "./lib/userPanelNav";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import Login from "./pages/Login";
import AdminLayout from "./pages/admin/AdminLayout";
import UserLayout from "./pages/user/UserLayout";
import { isAdminPanelRole } from "./lib/rbac";
import { useSessionGate } from "./hooks/useSessionGate";

// Every page is its own chunk (Phase 4.6): the shell, the login page and the
// layouts load first; a route downloads only when it is visited.
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const Connections = lazy(() => import("./pages/admin/Connections"));
const ConnectionActivity = lazy(() => import("./pages/admin/ConnectionActivity"));
const Models = lazy(() => import("./pages/admin/Models"));
const AdminApiKeys = lazy(() => import("./pages/admin/ApiKeys"));
const ApiKeyActivity = lazy(() => import("./pages/admin/ApiKeyActivity"));
const ApiKeyLogs = lazy(() => import("./pages/admin/ApiKeyLogs"));
const Plans = lazy(() => import("./pages/admin/Plans"));
const Users = lazy(() => import("./pages/admin/Users"));
const DeletedUsers = lazy(() => import("./pages/admin/DeletedUsers"));
const UserActivity = lazy(() => import("./pages/admin/UserActivity"));
const AdminUserMedia = lazy(() => import("./pages/admin/AdminUserMedia"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const ApiLogs = lazy(() => import("./pages/admin/ApiLogs"));
const AdminLogs = lazy(() => import("./pages/admin/AdminLogs"));
const SignInActivity = lazy(() => import("./pages/admin/SignInActivity"));
const Operations = lazy(() => import("./pages/admin/Operations"));
const CodeInterpreter = lazy(() => import("./pages/admin/CodeInterpreter"));
const ChatTools = lazy(() => import("./pages/admin/ChatTools"));
const BrowserExtension = lazy(() => import("./pages/admin/BrowserExtension"));
const DesktopAgent = lazy(() => import("./pages/admin/DesktopAgent"));
const DatabaseMonitor = lazy(() => import("./pages/admin/DatabaseMonitor"));
const ChatPanel = lazy(() => import("./components/ChatPanel"));
const Authentication = lazy(() => import("./pages/admin/Authentication"));
const SmtpServer = lazy(() => import("./pages/admin/SmtpServer"));
const ExchangeEws = lazy(() => import("./pages/admin/ExchangeEws"));
const MailConnections = lazy(() => import("./pages/user/Connections"));
const Groups = lazy(() => import("./pages/admin/Groups"));
const GroupActivity = lazy(() => import("./pages/admin/GroupActivity"));
const Docs = lazy(() => import("./pages/admin/Docs"));
const RetentionPolicy = lazy(() => import("./pages/admin/RetentionPolicy"));
const MemoryAdmin = lazy(() => import("./pages/admin/Memory"));
const FeatureAccess = lazy(() => import("./pages/admin/FeatureAccess"));
const StorageManagement = lazy(() => import("./pages/admin/StorageManagement"));
const MyActivity = lazy(() => import("./pages/MyActivity"));
const MediaLibrary = lazy(() => import("./pages/MediaLibrary"));
const UserManual = lazy(() => import("./pages/user/UserManual"));
const Roles = lazy(() => import("./pages/admin/Roles"));
const ProjectsPage = lazy(() => import("./pages/Projects"));
const ProjectWorkspacePage = lazy(() => import("./pages/ProjectWorkspace"));
const ProjectInviteClaimPage = lazy(() => import("./pages/ProjectInviteClaim"));
const ProjectActivity = lazy(() => import("./pages/ProjectActivity"));
const AdminProjectActivityRedirect = lazy(() => import("./pages/ProjectActivity").then((m) => ({ default: m.AdminProjectActivityRedirect })));
const ProjectUsage = lazy(() => import("./pages/admin/ProjectUsage"));
const AgentsOverview = lazy(() => import("./pages/admin/AgentsOverview"));
const AgentStudio = lazy(() => import("./pages/admin/AgentStudio"));
const KnowledgeBases = lazy(() => import("./pages/admin/KnowledgeBases"));
const ToolRegistry = lazy(() => import("./pages/admin/ToolRegistry"));
const AgentEvaluations = lazy(() => import("./pages/admin/AgentEvaluations"));
const AgentApprovals = lazy(() => import("./pages/admin/AgentApprovals"));
const AgentActivity = lazy(() => import("./pages/admin/AgentActivity"));
const AgentUsageActivity = lazy(() => import("./pages/admin/AgentUsageActivity"));
const SecuritySettings = lazy(() => import("./pages/admin/SecuritySettings"));
const Guardrails = lazy(() => import("./pages/admin/Guardrails"));
const Tickets = lazy(() => import("./pages/admin/Tickets"));
const Support = lazy(() => import("./pages/user/Support"));
const ExtensionConnect = lazy(() => import("./pages/ExtensionConnect"));
const DesktopConnect = lazy(() => import("./pages/DesktopConnect"));
const DesktopCallPage = lazy(() => import("./pages/user/DesktopCallPage"));


function Private({ children }: { children: React.ReactNode }) {
  const { session, loading } = useSessionGate();
  if (loading) return <div className="app-loading">Loading…</div>;
  if (!session) {
    return <Navigate to={isDesktopShell() ? "/login?desktop=1" : "/login"} replace />;
  }
  return <>{children}</>;
}

function PrivateAdmin({ children }: { children: React.ReactNode }) {
  const { session, loading } = useSessionGate();
  if (loading) return <div className="app-loading">Loading…</div>;
  if (isDesktopShell()) return <Navigate to="/app/chat?desktop=1" replace />;
  if (!session) return <Navigate to="/login" replace />;
  if (!isAdminPanelRole(session.role)) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** "/app": the first section this account may open (Chat, unless Feature Access closed it). */
function UserHome() {
  return <Navigate to={userHomePath(getCachedSession())} replace />;
}

/** The Windows shell never opens Administration, even for an admin account. */
function DesktopRouteGuard({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  if (isDesktopShell() && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
    return <Navigate to={desktopChatPath()} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <RouteErrorBoundary title="Alpharouter could not start">
      <Suspense fallback={<div className="app-loading">Loading…</div>}>
        <DesktopRouteGuard>
        <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />
      {/* Outside the app shell: the extension opens it in a tab of its own, signed in or not. */}
      <Route path="/extension/connect" element={<ExtensionConnect />} />
      <Route path="/desktop/connect" element={<DesktopConnect />} />
      <Route
        path="/admin"
        element={
          <PrivateAdmin>
            <AdminLayout />
          </PrivateAdmin>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="chat" element={<ChatPanel />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:projectId/activity" element={<AdminProjectActivityRedirect />} />
        <Route path="projects/:projectId" element={<ProjectWorkspacePage />} />
        <Route path="media" element={<MediaLibrary />} />
        <Route path="manual" element={<UserManual />} />
        <Route path="authentication" element={<Authentication />} />
        <Route path="smtp" element={<SmtpServer />} />
        <Route path="exchange-ews" element={<ExchangeEws />} />
        <Route path="my-connections" element={<MailConnections />} />
        <Route path="connections" element={<Connections />} />
        <Route path="connections/:connId/activity" element={<ConnectionActivity />} />
        <Route path="groups" element={<Groups />} />
        <Route path="groups/:groupId/activity" element={<GroupActivity />} />
        <Route path="models" element={<Models />} />
        <Route path="api-keys" element={<AdminApiKeys />} />
        <Route path="api-keys/:keyId/activity" element={<ApiKeyActivity />} />
        <Route path="api-keys/:keyId/logs" element={<ApiKeyLogs />} />
        <Route path="plans" element={<Plans />} />
        <Route path="roles" element={<Roles />} />
        <Route path="users" element={<Users />} />
        <Route path="deleted-users" element={<DeletedUsers />} />
        <Route path="users/:userId/activity" element={<UserActivity />} />
        <Route path="users/:userId/media" element={<AdminUserMedia />} />
        <Route path="my-activity" element={<MyActivity />} />
        <Route path="storage-management" element={<StorageManagement />} />
        <Route path="retention-policy" element={<RetentionPolicy />} />
        <Route path="memory" element={<MemoryAdmin />} />
        <Route path="storage" element={<Navigate to="/admin/storage-management" replace />} />
        <Route path="reports" element={<Reports />} />
        <Route path="project-usage" element={<ProjectUsage />} />
        <Route path="logs" element={<ApiLogs />} />
        <Route path="admin-logs" element={<AdminLogs />} />
        <Route path="sign-in-activity" element={<SignInActivity />} />
        <Route path="operations" element={<Operations />} />
        <Route path="debug" element={<Operations />} />
        <Route path="chat-tools" element={<ChatTools />} />
        <Route path="code-interpreter" element={<CodeInterpreter />} />
        <Route path="browser-extension" element={<BrowserExtension />} />
        <Route path="desktop-agent" element={<DesktopAgent />} />
        <Route path="feature-access" element={<FeatureAccess />} />
        <Route path="database" element={<DatabaseMonitor />} />
        <Route path="agents" element={<AgentsOverview />} />
        <Route path="agents/studio" element={<AgentStudio />} />
        <Route path="agents/:agentId/activity" element={<AgentUsageActivity />} />
        <Route path="knowledge" element={<KnowledgeBases />} />
        <Route path="agent-tools" element={<ToolRegistry />} />
        <Route path="agent-evaluations" element={<AgentEvaluations />} />
        <Route path="agent-approvals" element={<AgentApprovals />} />
        <Route path="agent-activity" element={<AgentActivity />} />
        <Route path="security-settings" element={<SecuritySettings />} />
        <Route path="guardrails" element={<Guardrails />} />
        <Route path="tickets" element={<Tickets />} />
        <Route path="tickets/list" element={<Tickets />} />
        <Route path="tickets/settings" element={<Tickets />} />
        <Route path="docs" element={<Docs />} />
      </Route>
      <Route
        path="/app"
        element={
          <Private>
            <UserLayout />
          </Private>
        }
      >
        <Route index element={<UserHome />} />
        <Route path="chat" element={<SectionGate section="chat"><ChatPanel /></SectionGate>} />
        <Route path="call" element={<SectionGate section="chat"><DesktopCallPage /></SectionGate>} />
        <Route path="projects" element={<SectionGate section="projects"><ProjectsPage /></SectionGate>} />
        <Route
          path="projects/invite"
          element={<SectionGate section="projects"><ProjectInviteClaimPage /></SectionGate>}
        />
        <Route
          path="projects/:projectId/activity"
          element={<SectionGate section="projects"><ProjectActivity /></SectionGate>}
        />
        <Route
          path="projects/:projectId"
          element={<SectionGate section="projects"><ProjectWorkspacePage /></SectionGate>}
        />
        <Route path="media" element={<MediaLibrary />} />
        <Route path="my-activity" element={<MyActivity />} />
        <Route path="support" element={<Support />} />
        <Route path="support/:ticketId" element={<Support />} />
        <Route path="connections" element={<MailConnections />} />
        <Route path="manual" element={<UserManual />} />
      </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        </DesktopRouteGuard>
      </Suspense>
    </RouteErrorBoundary>
  );
}
