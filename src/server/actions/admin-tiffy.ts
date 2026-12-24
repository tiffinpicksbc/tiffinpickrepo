"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import { adminOrNull } from "@/server/admin/auth";

/** Switches Tiffy on or off and sets its daily limit (set_tiffy_settings() checks the admin and audits it). */
export async function setTiffySettings(form: FormData): Promise<void> {
  const on = form.get("on") === "1";
  const limit = Number(form.get("limit"));
  if (!Number.isInteger(limit) || limit < 0 || limit > 9500) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_tiffy_settings", { p_on: on, p_daily_neurons: limit });
  if (error) logError("set_tiffy_settings failed", { code: error.code });
  revalidatePath("/admin/tiffy");
}
