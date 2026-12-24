// Google sign-in on our own address (founder, 2026-12-24: Google's screens and emails named "...supabase.co", which
// "looks fishy for users. It should say tiffinpicks.ca"). Google sends the customer back to tiffinpicks.ca; the server
// swaps the code for Google's ID token and hands that to Supabase (`signInWithIdToken`). Pure helpers, Web Crypto only.

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** A random URL-safe string (state, nonce, PKCE verifier). */
export const randomToken = (bytes = 32) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));

const sha256 = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** Google gets the SHA-256 of the nonce in hex; Supabase checks the token against the raw nonce. */
export const nonceHash = async (nonce: string) =>
  [...(await sha256(nonce))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** PKCE S256 challenge for a verifier. */
export const codeChallenge = async (verifier: string) => b64url(await sha256(verifier));

export const GOOGLE_CALLBACK_PATH = "/auth/google/callback";

export function googleAuthUrl(o: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonceHash: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: o.state,
    nonce: o.nonceHash,
    code_challenge: o.codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** What we keep in a short-lived cookie between leaving for Google and coming back. */
export type GoogleSignInCookie = { state: string; nonce: string; verifier: string; next: string };

export function readGoogleCookie(value: string | undefined): GoogleSignInCookie | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value) as Partial<GoogleSignInCookie>;
    return typeof v.state === "string" &&
      typeof v.nonce === "string" &&
      typeof v.verifier === "string" &&
      typeof v.next === "string"
      ? (v as GoogleSignInCookie)
      : null;
  } catch {
    return null;
  }
}
