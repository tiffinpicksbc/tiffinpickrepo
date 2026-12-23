"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { logError } from "@/lib/log";
import { serverEnv } from "@/server/env";

/**
 * The opt-out link in outreach emails. Opening the link changes nothing (mail scanners open links); the button on
 * the page does, through prospect_unsubscribe(), which anyone with the link may call.
 */
export async function stopEmails(form: FormData): Promise<void> {
  const token = z.string().uuid().safeParse(form.get("t"));
  if (!token.success) redirect("/stop-emails?done=0");
  const supabase = createClient<Database>(serverEnv.supabaseUrl(), serverEnv.supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("prospect_unsubscribe", { p_token: token.data });
  if (error) logError("prospect_unsubscribe failed", { code: error.code });
  redirect(`/stop-emails?done=${data ? 1 : 0}`);
}
