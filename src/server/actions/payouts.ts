"use server";

import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";
import { formatCents } from "@/lib/validation/menu";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { stripe, stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Admin: approve a drafted payout. approve_payout() checks the admin and returns the amount (never more than the
 * kitchen's payable now); the payout is capped again at what Stripe has available in the kitchen's account, then
 * made on that account (idempotency key `payout-<id>`, so a retry never pays twice) and recorded.
 */
export async function approvePayout(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("payoutId") ?? "");
  if (!UUID.test(id)) return { status: "error", message: "Payout not found." };
  const admin = await adminOrNull();
  if (!admin) return { status: "error", message: "Please sign in again." };
  if (!stripeReady())
    return { status: "error", message: "Stripe is not set up on this site, so nothing was paid." };

  const { data, error } = await admin.supabase.rpc("approve_payout", { p_payout: id });
  if (error) {
    if (error.code === "P0001") return { status: "error", message: error.message };
    logError("approve_payout failed", { code: error.code, payoutId: id });
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  const row = data?.[0];
  if (!row?.stripe_account_id) return { status: "error", message: "This kitchen has no Stripe account." };

  try {
    const balance = await stripe().balance.retrieve({}, { stripeAccount: row.stripe_account_id });
    const available = balance.available.find((b) => b.currency === "cad")?.amount ?? 0;
    const amount = Math.min(row.amount_cents, available);
    if (amount <= 0) {
      return {
        status: "error",
        message:
          "Stripe has no money available in this kitchen's account yet. Card payments take a few days to clear.",
      };
    }
    const payout = await stripe().payouts.create(
      { amount, currency: "cad", metadata: { payout_id: id } },
      { stripeAccount: row.stripe_account_id, idempotencyKey: `payout-${id}` },
    );
    const { error: recordError } = await createServiceClient().rpc("record_payout", {
      p_payout: id,
      p_stripe_payout: payout.id,
      p_amount: payout.amount,
      p_actor: admin.user.id,
    });
    if (recordError) throw new Error(`record_payout failed: ${recordError.code}`);
    revalidatePath("/admin/payouts");
    return {
      status: "success",
      message:
        amount < row.amount_cents
          ? `Paid ${formatCents(amount)}, all that Stripe had available. The rest goes in the next run.`
          : `Paid ${formatCents(amount)}.`,
    };
  } catch (e) {
    logError("payout failed", { payoutId: id, error: e });
    return { status: "error", message: "Stripe refused the payout. Please try again." };
  }
}

/** Admin: skip a drafted payout with a reason. The money stays for the next run. */
export async function skipPayout(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("payoutId") ?? "");
  const note = String(form.get("note") ?? "").trim();
  const admin = await adminOrNull();
  if (!admin || !UUID.test(id)) return { status: "error", message: "Please sign in again." };
  const { error } = await admin.supabase.rpc("skip_payout", { p_payout: id, p_note: note });
  if (error) {
    if (error.code === "P0001")
      return { status: "error", message: error.message, errors: { note: error.message } };
    logError("skip_payout failed", { code: error.code, payoutId: id });
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  revalidatePath("/admin/payouts");
  return { status: "success", message: "Skipped. The money is included in the next run." };
}
