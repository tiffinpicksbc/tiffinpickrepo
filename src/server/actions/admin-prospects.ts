"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { PROSPECT_STATUSES } from "@/lib/prospects/status";
import { formDataToObject } from "@/lib/validation/waitlist";
import { logError } from "@/lib/log";
import { adminOrNull } from "@/server/admin/auth";
import { checkWebsite } from "@/server/prospects/fetch-page";

const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(PROSPECT_STATUSES),
  notes: z.string().max(1000).optional().default(""),
});
const idSchema = z.object({ id: z.string().uuid() });

/** Records outreach (set_prospect_status() checks the admin and writes the audit entry). */
export async function setProspectStatus(form: FormData): Promise<void> {
  const parsed = statusSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_prospect_status", {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes,
  });
  if (error) logError("set_prospect_status failed", { code: error.code });
  revalidatePath("/admin/prospects");
}

/** "Check for updates": reads the provider's website and stores what it found for the admin to review. */
export async function checkProspect(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { data: prospect } = await admin.supabase
    .from("kitchen_prospects")
    .select("website")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!prospect) return;
  const found = await checkWebsite(prospect.website);
  const { error } = await admin.supabase.rpc("record_prospect_check", {
    p_id: parsed.data.id,
    p_found: found,
  });
  if (error) logError("record_prospect_check failed", { code: error.code });
  revalidatePath("/admin/prospects");
}

/** "Use these": copies what the last check found onto the prospect (apply_prospect_check(), audited). */
export async function applyProspectCheck(form: FormData): Promise<void> {
  const parsed = idSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("apply_prospect_check", { p_id: parsed.data.id });
  if (error) logError("apply_prospect_check failed", { code: error.code });
  revalidatePath("/admin/prospects");
  revalidatePath("/tiffin", "layout");
}
