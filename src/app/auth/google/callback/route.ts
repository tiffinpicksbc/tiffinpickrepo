import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { GOOGLE_CALLBACK_PATH, readGoogleCookie } from "@/lib/auth/google-oauth";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { GOOGLE_COOKIE } from "@/server/auth/google-cookie";
import { serverEnv } from "@/server/env";
import { createSessionClient } from "@/server/supabase/session";

/**
 * Google sends the customer back here (our own address, founder 2026-12-24). We check the state, swap the code for
 * Google's ID token, and sign the customer in to Supabase with it. Any failure goes back to sign-in with a message.
 */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const saved = readGoogleCookie(jar.get(GOOGLE_COOKIE)?.value);
  jar.delete({ name: GOOGLE_COOKIE, path: GOOGLE_CALLBACK_PATH });
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const google = serverEnv.googleClient();
  const fail = (reason: string) => {
    // Cancelling on Google's screen is not an error worth logging.
    if (reason !== "access_denied") logError("google sign-in failed", { reason });
    return back("/account/login?error=google");
  };
  if (params.get("error")) return fail(params.get("error") ?? "error");
  if (!saved || !code || !google || params.get("state") !== saved.state) return fail("state");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: google.id,
      client_secret: google.secret,
      redirect_uri: `${site.url}${GOOGLE_CALLBACK_PATH}`,
      grant_type: "authorization_code",
      code_verifier: saved.verifier,
    }),
  });
  const token = res.ok ? ((await res.json()) as { id_token?: string }).id_token : undefined;
  if (!token) return fail(`token ${res.status}`);

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce: saved.nonce });
  if (error) return fail(`supabase ${error.code ?? error.message}`);
  return back(saved.next);
}

/** A relative Location keeps the browser on the host where the session cookie was just set. */
const back = (to: string) => new Response(null, { status: 303, headers: { Location: to } });
