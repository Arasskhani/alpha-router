/**
 * PKCE connect helpers for the desktop Dot (opens /desktop/connect in the main WebView).
 */

const REDIRECT = "alpharouter://connected";

function b64url(bytes: ArrayBuffer): string {
  const bin = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const verifier = b64url(raw.buffer).slice(0, 43);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(digest) };
}

export function connectUrl(base: string, challenge: string, state: string): string {
  const params = new URLSearchParams({
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  });
  return `${base.replace(/\/+$/, "")}/desktop/connect?${params}`;
}

export const DESKTOP_REDIRECT_URI = REDIRECT;