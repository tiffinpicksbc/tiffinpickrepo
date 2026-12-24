"use server";

import { revalidatePath } from "next/cache";
import { adminOrNull } from "@/server/admin/auth";
import { logError } from "@/lib/log";

/** Switches the desktop home page (set_home_design() checks the admin and writes the audit entry). */
export async function setHomeDesign(form: FormData): Promise<void> {
  const design = form.get("design");
  if (design !== "original" && design !== "editorial") return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_home_design", { p_design: design });
  if (error) logError("set_home_design failed", { code: error.code });
  revalidatePath("/admin/site");
  revalidatePath("/");
}
