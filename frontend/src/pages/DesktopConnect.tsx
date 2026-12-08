import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, bootstrapSession, formatApiError, type SessionInfo } from "../api";
import { forgetAfterLogin, rememberAfterLogin } from "../lib/afterLogin";
import { PRODUCT_NAME } from "../lib/brand";
import { applyThemeToDocument } from "../lib/themeCache";

export type DesktopConnectRequest = {
  redirectUri: string;
  codeChallenge: string;
  state: string;
};

const REDIRECT_RE = /^alpharouter:\/\/connected$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function parseDesktopConnectRequest(search: string): DesktopConnectRequest | null {
  const params = new URLSearchParams(search);
  const redirectUri = params.get("redirect_uri") ?? "";
  const codeChallenge = params.get("code_challenge") ?? "";
  const state = params.get("state") ?? "";
  if (!REDIRECT_RE.test(redirectUri) || params.get("code_challenge_method") !== "S256") return null;
  if (!CHALLENGE_RE.test(codeChallenge) || !STATE_RE.test(state)) return null;
  return { redirectUri, codeChallenge, state };
}

export const STUCK_AFTER_MS = 4000;

export const navigation = {
  go(url: string) {
    window.location.assign(url);
  },
};

type DesktopInfo = { permitted: boolean };

type View =
  | { kind: "checking" }
  | { kind: "invalid" }
  | { kind: "refused"; message: string }
  | { kind: "consent"; session: SessionInfo; error?: string }
  | { kind: "leaving"; denied: boolean };

const NOT_PERMITTED = "The desktop app is not enabled for your account. Ask your administrator to turn it on.";

export default function DesktopConnect() {
  const location = useLocation();
  const nav = useNavigate();
  const request = useMemo(() => parseDesktopConnectRequest(location.search), [location.search]);
  const [state, setView] = useState<View>({ kind: "checking" });
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState(false);
  const view: View = request ? state : { kind: "invalid" };
  const leaving = view.kind === "leaving";

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setStuck(true), STUCK_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    document.title = `Connect the desktop app | ${PRODUCT_NAME}`;
    applyThemeToDocument();
    document.body.classList.add("login-route");
    return () => document.body.classList.remove("login-route");
  }, []);

  useEffect(() => {
    if (!request) return;
    let active = true;
    rememberAfterLogin(location.pathname + location.search);
    (async () => {
      let session: SessionInfo;
      try {
        session = await bootstrapSession();
      } catch {
        if (active) nav("/login", { replace: true });
        return;
      }
      if (session.is_active === false) {
        forgetAfterLogin();
        if (active) setView({ kind: "refused", message: "Your account is disabled, so it cannot connect the desktop app." });
        return;
      }
      let info: DesktopInfo | null = null;
      try {
        info = await api<DesktopInfo>("/api/desktop/me");
      } catch {
        info = null;
      }
      if (!active) return;
      if (info && !info.permitted) {
        forgetAfterLogin();
        setView({ kind: "refused", message: NOT_PERMITTED });
      } else {
        setView({ kind: "consent", session });
      }
    })();
    return () => {
      active = false;
    };
  }, [request, location.pathname, location.search, nav]);

  async function answer(session: SessionInfo, deny: boolean) {
    if (!request || busy) return;
    setBusy(true);
    try {
      const result = await api<{ redirect_to: string }>("/api/desktop/authorize", {
        method: "POST",
        body: JSON.stringify({
          redirect_uri: request.redirectUri,
          code_challenge: request.codeChallenge,
          code_challenge_method: "S256",
          state: request.state,
          deny,
        }),
      });
      if (!result.redirect_to.startsWith(`${request.redirectUri}?`)) throw new Error("The server answered with an unexpected address.");
      forgetAfterLogin();
      setView({ kind: "leaving", denied: deny });
      navigation.go(result.redirect_to);
    } catch (err) {
      setView({ kind: "consent", session, error: formatApiError(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page extension-connect">
      <div className="login-page__mesh" aria-hidden />
      <div className="extension-connect__shell">
        <section className="login-panel extension-connect__panel" aria-labelledby="desktop-connect-title">
          <p className="login-panel__eyebrow">Desktop app</p>
          {view.kind === "checking" && (
            <h1 className="login-panel__title" id="desktop-connect-title">
              Checking…
            </h1>
          )}
          {view.kind === "invalid" && (
            <>
              <h1 className="login-panel__title" id="desktop-connect-title">
                This link cannot connect the desktop app
              </h1>
              <p className="form-error" role="alert">
                It is incomplete or was changed. Open the desktop app and choose Connect again.
              </p>
            </>
          )}
          {view.kind === "refused" && (
            <>
              <h1 className="login-panel__title" id="desktop-connect-title">
                Cannot connect
              </h1>
              <p className="form-error" role="alert">
                {view.message}
              </p>
            </>
          )}
          {view.kind === "consent" && (
            <>
              <h1 className="login-panel__title" id="desktop-connect-title">
                Connect the desktop app?
              </h1>
              <p className="login-panel__lede">
                Signed in as <strong>{view.session.username}</strong>. The app on this computer may use your account to chat and,
                if your administrator allows it, act on your desktop.
              </p>
              {view.error ? (
                <p className="form-error" role="alert">
                  {view.error}
                </p>
              ) : null}
              <div className="login-panel__actions">
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void answer(view.session, false)}>
                  Allow
                </button>
                <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void answer(view.session, true)}>
                  Deny
                </button>
              </div>
            </>
          )}
          {view.kind === "leaving" && (
            <>
              <h1 className="login-panel__title" id="desktop-connect-title">
                {view.denied ? "Denied" : "Returning to the app…"}
              </h1>
              {stuck ? (
                <p className="muted-text">If the desktop app did not open, switch back to it manually.</p>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}