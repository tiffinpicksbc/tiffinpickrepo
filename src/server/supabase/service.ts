import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { serverEnv } from "@/server/env";

/**
 * Service-role client. Bypasses RLS, so use it ONLY for writes that have
 * already been validated and rate-limited on the server (public forms), and
 * for test set-up. Never pass it, or anything it returns unfiltered, to the browser.
 */
export function createServiceClient() {
  return createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
