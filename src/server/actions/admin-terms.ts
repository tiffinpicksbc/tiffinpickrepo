"use server";

import { revalidatePath } from "next/cache";
import { kitchenTermsSchema, platformTermsSchema } from "@/lib/marketplace/terms";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";

const SAVE_FAILED: FormState = { status: "error", message: "Could not save. Please try again." };
const NOT_ADMIN: FormState = { status: "error", message: "Your session has ended. Please sign in again." };

/** Default commission and payout schedule for every kitchen without its own terms. */
export async function updatePlatformTerms(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = platformTermsSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const { supabase, user } = admin;
  const d = parsed.data;

  const { data: before } = await supabase.from("platform_settings").select("*").single();
  const { error } = await supabase
    .from("platform_settings")
    .update({
      default_commission_bps: d.commission,
      default_payout_frequency: d.payoutFrequency,
      default_payout_weekday: d.payoutWeekday,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq("id", true);
  if (error) return SAVE_FAILED;

  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "update_platform_terms",
    target_table: "platform_settings",
    metadata: {
      before: before && {
        commission_bps: before.default_commission_bps,
        payout_frequency: before.default_payout_frequency,
        payout_weekday: before.default_payout_weekday,
      },
      after: {
        commission_bps: d.commission,
        payout_frequency: d.payoutFrequency,
        payout_weekday: d.payoutWeekday,
      },
    },
  });
  revalidatePath("/admin/terms");
  return { status: "success", message: "Defaults saved." };
}

/** One kitchen's own commission and payout schedule. Blank fields mean "use the default". */
export async function updateKitchenTerms(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = kitchenTermsSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const { supabase, user } = admin;
  const d = parsed.data;

  const { data: before } = await supabase
    .from("vendors")
    .select("commission_bps, payout_frequency, payout_weekday, terms_note")
    .eq("id", d.vendorId)
    .single();
  if (!before) return { status: "error", message: "That kitchen no longer exists." };

  const after = {
    commission_bps: d.commission,
    payout_frequency: d.payoutFrequency,
    payout_weekday: d.payoutWeekday,
    terms_note: d.note,
  };
  const { error } = await supabase.from("vendors").update(after).eq("id", d.vendorId);
  if (error) return SAVE_FAILED;

  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "update_kitchen_terms",
    target_table: "vendors",
    target_id: d.vendorId,
    metadata: { before, after },
  });
  revalidatePath("/admin/terms");
  revalidatePath(`/admin/terms/${d.vendorId}`);
  return { status: "success", message: "Kitchen terms saved." };
}
