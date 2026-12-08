import { useEffect, useState } from "react";
import { api, formatApiError } from "../api";
import { useConfirm } from "../context/ConfirmContext";
import { formatLocalDateTime } from "../lib/dateTime";
import { PRODUCT_NAME } from "../lib/brand";
import { isDesktopShell } from "../lib/desktopApp";
import { bridgeErrorText, desktopBridgeAvailable, openDesktopSetup } from "../lib/desktopBridge";

type ConnectedDesktop = {
  id: string;
  device_name: string;
  created_at: string | null;
  last_used_at: string | null;
  last_ip: string | null;
  app_version: string | null;
};

export default function DesktopPanel() {
  const { confirm } = useConfirm();
  const [items, setItems] = useState<ConnectedDesktop[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const [setupError, setSetupError] = useState("");
  const inDesktopApp = isDesktopShell();

  useEffect(() => {
    let active = true;
    api<{ items: ConnectedDesktop[] }>("/api/desktop/sessions")
      .then((rows) => {
        if (active) setItems(rows.items);
      })
      .catch((err) => {
        if (active) setError(formatApiError(err));
      });
    return () => {
      active = false;
    };
  }, [reloads]);

  async function disconnect(row: ConnectedDesktop) {
    const name = row.device_name || "this computer";
    const ok = await confirm({
      title: "Disconnect this desktop?",
      message: `The ${PRODUCT_NAME} app on ${name} stops using your account until someone connects it again.`,
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!ok) return;
    setBusyId(row.id);
    setMessage("");
    setError("");
    try {
      await api(`/api/desktop/sessions/${encodeURIComponent(row.id)}`, { method: "DELETE" });
      setMessage(`Disconnected ${name}.`);
      setReloads((n) => n + 1);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="settings-section">
      {inDesktopApp && desktopBridgeAvailable() ? (
        <>
          <h3 className="settings-section__title">Windows client</h3>
          <p className="muted-text">Change the server URL or the folder where code is saved on this PC.</p>
          {setupError ? <p className="form-error">{setupError}</p> : null}
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setSetupError("");
              void openDesktopSetup().catch((err) => setSetupError(bridgeErrorText(err)));
            }}
          >
            Server &amp; workspace folder…
          </button>
        </>
      ) : null}
      <h3 className="settings-section__title">Desktop connections</h3>
      <p className="muted-text">
        Computers where you signed in through the Windows desktop app. Disconnect a machine you no longer use.
      </p>
      {message ? <p className="form-success">{message}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}
      {items === null ? <p className="muted-text">Loading…</p> : null}
      {items?.length === 0 ? <p className="muted-text">No desktop app is connected.</p> : null}
      {items && items.length > 0 ? (
        <ul className="settings-list">
          {items.map((row) => (
            <li key={row.id} className="settings-list__row">
              <div>
                <strong>{row.device_name || "Desktop"}</strong>
                {row.app_version ? <span className="muted-text"> · v{row.app_version}</span> : null}
                <div className="muted-text">
                  Last used {formatLocalDateTime(row.last_used_at) || "—"}
                  {row.last_ip ? ` · ${row.last_ip}` : ""}
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--danger"
                disabled={busyId === row.id}
                onClick={() => void disconnect(row)}
              >
                Disconnect
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}