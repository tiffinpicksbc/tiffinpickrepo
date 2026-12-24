import "server-only";
import { logError } from "@/lib/log";
import { serverEnv } from "@/server/env";

let cached: { on: boolean; at: number } | undefined;

/**
 * Whether "Continue with Google" is switched on in Supabase (Authentication, Sign In / Providers, Google). The button
 * shows only then, so it appears by itself once the founder has set Google up, with no deploy. Read from Supabase's
 * public auth settings, kept 5 minutes; off if the lookup fails.
 */
export async function googleSignInOn(): Promise<boolean> {
  if (serverEnv.googleClient()) return true;
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.on;
  try {
    const res = await fetch(`${serverEnv.supabaseUrl()}/auth/v1/settings`, {
      headers: { apikey: serverEnv.supabasePublishableKey() },
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as { external?: { google?: boolean } };
    cached = { on: body.external?.google === true, at: Date.now() };
  } catch (error) {
    logError("auth settings lookup failed", { message: error instanceof Error ? error.message : "unknown" });
    cached = { on: false, at: Date.now() };
  }
  return cached.on;
}
