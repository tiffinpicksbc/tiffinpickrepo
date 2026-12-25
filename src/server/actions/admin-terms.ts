"use server";

import { revalidatePath } from "next/cache";
import {
  commissionModelSchema,
  kitchenTermsSchema,
  orderRulesSchema,
  platformTermsSchema,
} from "@/lib/marketplace/terms";
import { creditRulesSchema } from "@/lib/marketplace/credits";
import { logError } from "@/lib/log";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";

const SAVE_FAILED: FormState = { status: "error", message: "Could not save. Please try again." };
const NOT_ADMIN: FormState = { status: "error", message: "Your session has ended. Please sign in again." };

/** Default commission, payout schedule and new-kitchen protections for kitchens without their own. */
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
      default_reserve_bps: d.reserve,
      default_new_kitchen_days: d.newKitchenDays,
      default_first_payout_delay_days: d.firstPayoutDelayDays,
      default_new_kitchen_daily_order_limit: d.orderLimit,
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
        reserve_bps: before.default_reserve_bps,
        new_kitchen_days: before.default_new_kitchen_days,
        first_payout_delay_days: before.default_first_payout_delay_days,
        new_kitchen_daily_order_limit: before.default_new_kitchen_daily_order_limit,
      },
      after: {
        commission_bps: d.commission,
        payout_frequency: d.payoutFrequency,
        payout_weekday: d.payoutWeekday,
        reserve_bps: d.reserve,
        new_kitchen_days: d.newKitchenDays,
        first_payout_delay_days: d.firstPayoutDelayDays,
        new_kitchen_daily_order_limit: d.orderLimit,
      },
    },
  });
  revalidatePath("/admin/terms");
  return { status: "success", message: "Defaults saved." };
}

/** One kitchen's own terms and protections. Blank fields mean "use the default". */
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
    .select(
      "commission_bps, payout_frequency, payout_weekday, terms_note, reserve_bps, new_kitchen_days, first_payout_delay_days, new_kitchen_daily_order_limit",
    )
    .eq("id", d.vendorId)
    .single();
  if (!before) return { status: "error", message: "That kitchen no longer exists." };

  const after = {
    commission_bps: d.commission,
    payout_frequency: d.payoutFrequency,
    payout_weekday: d.payoutWeekday,
    reserve_bps: d.reserve,
    new_kitchen_days: d.newKitchenDays,
    first_payout_delay_days: d.firstPayoutDelayDays,
    new_kitchen_daily_order_limit: d.orderLimit,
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

/** Order rules: when changes close, catering notice and cancellation default, kitchens' notice to leave. */
export async function updateOrderRules(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = orderRulesSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const { supabase, user } = admin;
  const d = parsed.data;

  const { data: before } = await supabase
    .from("platform_settings")
    .select(
      "change_cutoff_hours, catering_min_days_ahead, default_catering_cancel_hours, leaving_notice_days",
    )
    .single();
  const after = {
    change_cutoff_hours: d.changeCutoffHours,
    catering_min_days_ahead: d.cateringMinDaysAhead,
    default_catering_cancel_hours: d.cateringCancelHours,
    leaving_notice_days: d.leavingNoticeDays,
  };
  const { error } = await supabase
    .from("platform_settings")
    .update({ ...after, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq("id", true);
  if (error) return SAVE_FAILED;

  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "update_order_rules",
    target_table: "platform_settings",
    metadata: { before, after },
  });
  revalidatePath("/admin/terms");
  return { status: "success", message: "Order rules saved. They apply from now on." };
}

/** Tiffin Picks credit amounts (set_credit_rules(), admin, audited). Credits already given keep their amounts. */
export async function updateCreditRules(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = creditRulesSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const d = parsed.data;
  const { error } = await admin.supabase.rpc("set_credit_rules", {
    p_launch_credit_cents: d.launchCredit,
    p_credit_amount_cents: d.creditAmount,
    p_credit_every_cents: d.creditEvery,
    p_credit_min_order_cents: d.creditMinOrder,
    p_credit_days: d.creditDays,
  });
  if (error) {
    logError("set_credit_rules failed", { code: error.code });
    return SAVE_FAILED;
  }
  const { error: referralError } = await admin.supabase.rpc("set_referral_rules", {
    p_referral_credit_cents: d.referralCredit,
    p_referral_monthly_limit: d.referralLimit,
  });
  if (referralError) {
    logError("set_referral_rules failed", { code: referralError.code });
    return SAVE_FAILED;
  }
  revalidatePath("/admin/terms");
  revalidatePath("/", "layout");
  return { status: "success", message: "Credit rules saved. They apply from now on." };
}

/** Commission by who found the customer, and the kitchen-customer welcome credit (set_commission_model(), audited). */
export async function updateCommissionModel(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = commissionModelSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const admin = await adminOrNull();
  if (!admin) return NOT_ADMIN;
  const d = parsed.data;
  const { error } = await admin.supabase.rpc("set_commission_model", {
    p_found_intro_months: d.foundIntroMonths,
    p_found_later_bps: d.foundLater,
    p_own_bps: d.own,
    p_link_days: d.linkDays,
    p_claim_days: d.claimDays,
    p_own_welcome_credit_cents: d.ownWelcomeCredit,
  });
  if (error) {
    logError("set_commission_model failed", { code: error.code });
    return SAVE_FAILED;
  }
  revalidatePath("/admin/terms");
  revalidatePath("/admin/rule-book");
  return {
    status: "success",
    message: "Saved. New orders use these rates; orders already placed keep theirs.",
  };
}
