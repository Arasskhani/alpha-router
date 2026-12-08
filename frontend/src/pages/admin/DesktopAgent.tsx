import { useCallback, useEffect, useState } from "react";
import AdminPage from "../../components/AdminPage";
import { api, formatApiError } from "../../api";
import { useConfirm } from "../../context/ConfirmContext";
import { useReadOnly } from "../../context/ReadOnlyContext";

type DesktopSettings = {
  enabled: boolean;
  full_control_enabled: boolean;
  agent_max_steps: number;
  agent_max_minutes: number;
  agent_default_mode: "ask" | "plan" | "auto";
  agent_auto_mode: boolean;
  agent_review_model: string | null;
  screenshot_max_side: number;
  screenshots_kept: number;
  screenshot_after_action: boolean;
  save_runs: boolean;
  private_runs: boolean;
  workspace_roots: string[];
  minimum_app_version: string;
  agent_models: string[];
  agent_recommended_model: string | null;
};

export default function DesktopAgent() {
  const readOnly = useReadOnly();
  const { confirm } = useConfirm();
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setSettings(await api<DesktopSettings>("/api/admin/desktop/settings"));
      setError("");
    } catch (err) {
      setError(formatApiError(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!settings || readOnly) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/admin/desktop/settings", { method: "PUT", body: JSON.stringify(settings) });
      setNotice("Saved.");
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function disconnectAll() {
    if (readOnly) return;
    const ok = await confirm({
      title: "Disconnect all desktops?",
      message: "Every connected Windows app stops working until users connect again.",
      confirmLabel: "Disconnect all",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const body = await api<{ disconnected: number }>("/api/admin/desktop/disconnect-all", { method: "POST" });
      setNotice(`Disconnected ${body.disconnected} installation(s).`);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusy(false);
    }
  }

  if (!settings) {
    return (
      <AdminPage title="Desktop app">
        {error ? <p className="form-error">{error}</p> : <p className="muted-text">Loading…</p>}
      </AdminPage>
    );
  }

  return (
    <AdminPage title="Desktop app">
      <p className="muted-text" style={{ marginTop: 0 }}>
        Who may use the desktop app and agent is on Chat Tools. Here: full control, workspace roots, and agent limits.
      </p>
      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="form-success">{notice}</p> : null}
      <div className="admin-actions" style={{ marginBottom: "1rem" }}>
        <button type="button" className="btn btn--ghost btn--danger" disabled={busy || readOnly} onClick={() => void disconnectAll()}>
          Disconnect all desktops
        </button>
      </div>
      <label className="admin-check">
        <input
          type="checkbox"
          checked={settings.enabled}
          disabled={readOnly}
          onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
        />
        Desktop app enabled organisation-wide
      </label>
      <label className="admin-check">
        <input
          type="checkbox"
          checked={settings.full_control_enabled}
          disabled={readOnly}
          onChange={(e) => setSettings({ ...settings, full_control_enabled: e.target.checked })}
        />
        Full control (mouse, keyboard, screen) when users have the Desktop Control tool
      </label>
      <label>
        Max steps per run
        <input
          type="number"
          value={settings.agent_max_steps}
          disabled={readOnly}
          onChange={(e) => setSettings({ ...settings, agent_max_steps: Number(e.target.value) })}
        />
      </label>
      <label>
        Max minutes per run
        <input
          type="number"
          value={settings.agent_max_minutes}
          disabled={readOnly}
          onChange={(e) => setSettings({ ...settings, agent_max_minutes: Number(e.target.value) })}
        />
      </label>
      <label>
        Minimum desktop app version
        <input
          type="text"
          value={settings.minimum_app_version}
          disabled={readOnly}
          onChange={(e) => setSettings({ ...settings, minimum_app_version: e.target.value })}
        />
      </label>
      <label>
        Workspace roots (one path per line)
        <textarea
          rows={4}
          value={settings.workspace_roots.join("\n")}
          disabled={readOnly}
          onChange={(e) =>
            setSettings({
              ...settings,
              workspace_roots: e.target.value
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
      </label>
      <button type="button" className="btn btn--primary" disabled={busy || readOnly} onClick={() => void save()}>
        Save
      </button>
    </AdminPage>
  );
}