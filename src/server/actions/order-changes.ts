"use server";

import { hoursLabel } from "@/lib/marketplace/orders";
import { orderRules } from "@/server/kitchens";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { site } from "@/lib/site";
import { eventDateLabel } from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import type { FormState } from "@/server/actions/form-state";
import { sendEmail } from "@/server/email";
import { stripe, stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";
import { logError } from "@/lib/log";

// Customers change their own orders. The database functions check ownership, status and the 12-hour cutoff,
// and their P0001 messages are written for customers.

const uuid = z.uuid();
const failed = (message: string): FormState => ({ status: "error", message });

function fromError(error: { code?: string; message: string } | null, what: string): FormState | null {
  if (!error) return null;
  if (error.code === "P0001") return failed(error.message);
  if (error.code !== "P0002") logError(`order ${what} failed`, { code: error.code });
  return failed("Something went wrong. Please try again.");
}

const refresh = (orderId: string) => {
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account");
};

export async function skipMeal(_prev: FormState, form: FormData): Promise<FormState> {
  const orderId = uuid.safeParse(form.get("orderId"));
  const deliveryId = uuid.safeParse(form.get("deliveryId"));
  if (!orderId.success || !deliveryId.success) return failed("Something went wrong. Please try again.");
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("skip_my_meal", { p_delivery: deliveryId.data });
  const bad = fromError(error, "skip");
  if (bad) return bad;
  refresh(orderId.data);
  // The meal's Skip button goes away with it, so the confirmation is shown at the top of the page.
  redirect(`/account/orders/${orderId.data}?done=skipped`);
}

export async function pauseOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const orderId = uuid.safeParse(form.get("orderId"));
  if (!orderId.success) return failed("Something went wrong. Please try again.");
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("pause_my_order", { p_order: orderId.data });
  const bad = fromError(error, "pause");
  if (bad) return bad;
  refresh(orderId.data);
  const rules = await orderRules();
  return {
    status: "success",
    message: `Paused. Meals inside the next ${hoursLabel(rules.change_cutoff_hours)} still come.`,
  };
}

export async function resumeOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const orderId = uuid.safeParse(form.get("orderId"));
  const from = z.iso.date().safeParse(form.get("from"));
  if (!orderId.success) return failed("Something went wrong. Please try again.");
  if (!from.success) return { status: "error", errors: { from: "Please pick a date." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("resume_my_order", { p_order: orderId.data, p_from: from.data });
  const bad = fromError(error, "resume");
  if (bad) return bad;
  refresh(orderId.data);
  return { status: "success", message: "Resumed. Your meals are back on the schedule." };
}

/**
 * Cancels and refunds every meal not yet on its way (founder decision). The refund comes back from the
 * kitchen's transfer and returns our commission on it. Safe to submit again: the same idempotency key means
 * Stripe refunds once, and a refund that failed is retried.
 */
export async function cancelOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const orderId = uuid.safeParse(form.get("orderId"));
  if (!orderId.success) return failed("Something went wrong. Please try again.");
  if (form.get("confirm") !== "on") {
    return { status: "error", errors: { confirm: "Tick the box to confirm you want to cancel." } };
  }
  const supabase = await createSessionClient();
  const { data: order } = await supabase
    .from("orders")
    .select("stripe_payment_intent_id")
    .eq("id", orderId.data)
    .maybeSingle();
  if (!order) return failed("Order not found.");
  if (order.stripe_payment_intent_id && !stripeReady()) {
    return failed("Refunds are not available right now. Please try again later.");
  }
  const { data, error } = await supabase.rpc("cancel_my_order", { p_order: orderId.data });
  const bad = fromError(error, "cancel");
  if (bad) return bad;
  const owed = data?.[0];
  refresh(orderId.data);

  if (owed?.payment_intent && owed.refund_cents > 0 && !owed.refund_id) {
    try {
      const refund = await stripe().refunds.create(
        {
          payment_intent: owed.payment_intent,
          amount: owed.refund_cents,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: { order_id: orderId.data, reason: "customer_cancelled" },
        },
        { idempotencyKey: `cancel-${orderId.data}` },
      );
      await createServiceClient()
        .from("orders")
        .update({ cancel_refund_id: refund.id })
        .eq("id", orderId.data);
    } catch (e) {
      logError("cancel refund failed", { orderId: orderId.data, error: e });
      return failed(
        "Your order is cancelled, but the refund did not go through yet. Please press Retry refund.",
      );
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: after } = await supabase
    .from("orders")
    .select("cancel_ends_on")
    .eq("id", orderId.data)
    .maybeSingle();
  const lastMeal = after?.cancel_ends_on ? eventDateLabel(after.cancel_ends_on) : null;
  if (user?.email && owed) {
    await sendEmail({
      to: user.email,
      subject: "Your Tiffin Picks order is cancelled",
      idempotencyKey: `order-cancelled/${orderId.data}`,
      text: [
        lastMeal
          ? `Your plan is cancelled. Your last meal comes on ${lastMeal}: the kitchen is paid for that week already.${owed.refund_cents > 0 ? ` We're refunding ${formatCents(owed.refund_cents)} for the meals after that. It usually reaches your card in 5 to 10 business days.` : ""}`
          : owed.refund_cents > 0
            ? `Your order is cancelled. We're refunding ${formatCents(owed.refund_cents)} for the meals that weren't delivered. It usually reaches your card in 5 to 10 business days.`
            : "Your order is cancelled.",
        `Details: ${site.url}/account/orders/${orderId.data}`,
      ].join("\n\n"),
    });
  }
  // The change panel goes away with a cancelled order, so the confirmation is shown at the top of the page.
  redirect(`/account/orders/${orderId.data}?done=cancelled`);
}
