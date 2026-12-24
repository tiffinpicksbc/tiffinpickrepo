"use server";

import { revalidatePath } from "next/cache";
import { declineSchema, orderIdSchema } from "@/lib/marketplace/kitchen-orders";
import { logError } from "@/lib/log";
import { fieldErrors, formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { emailOrderAccepted, emailOrderDeclined } from "@/server/kitchen/customer-emails";
import { refundDeclinedOrder } from "@/server/kitchen/decline-refund";

// Accepting and declining orders. The status changes run as the signed-in owner through accept_order() and
// decline_order(), which check ownership and the order's state; only the Stripe refund uses the server's keys.

const SIGNED_OUT: FormState = { status: "error", message: "Your session has ended. Please sign in again." };
const FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };

/** Turns a database refusal into words for the owner. */
function refusal(error: { code?: string; message: string }): FormState {
  if (error.code === "P0001") return { status: "error", message: `${error.message}.` };
  if (error.code === "42501") return { status: "error", message: "We couldn't find that order." };
  logError("kitchen order action failed", { error });
  return FAILED;
}

async function session() {
  const s = await kitchenOrNull();
  return s?.kitchen ? s : null;
}

function done(message: string): FormState {
  revalidatePath("/kitchen/orders");
  revalidatePath("/kitchen/prep");
  revalidatePath("/kitchen/deliveries");
  return { status: "success", message };
}

export async function acceptOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = orderIdSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return FAILED;
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { error } = await s.supabase.rpc("accept_order", { p_order: parsed.data.orderId });
  if (error) return refusal(error);
  await emailOrderAccepted(parsed.data.orderId);
  return done(
    "Accepted. The customer gets the confirmation and receipt by email, and the meals are on your prep sheet and delivery list.",
  );
}

const REFUND_MESSAGES = {
  not_needed: "Declined. No payment was taken, so there is nothing to refund.",
  requested: "Declined. The customer gets a full refund.",
  pending: "Declined. We couldn't reach Stripe for the refund yet; it is retried from this page.",
} as const;

export async function declineOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = declineSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };
  const s = await session();
  if (!s) return SIGNED_OUT;
  const { error } = await s.supabase.rpc("decline_order", {
    p_order: parsed.data.orderId,
    p_reason: parsed.data.reason,
  });
  if (error) return refusal(error);
  const outcome = await refundDeclinedOrder(parsed.data.orderId);
  await emailOrderDeclined(parsed.data.orderId);
  return done(REFUND_MESSAGES[outcome]);
}

/** Asks Stripe again for a declined order's refund that is still pending. */
export async function retryDeclineRefund(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = orderIdSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return FAILED;
  const s = await session();
  if (!s) return SIGNED_OUT;
  // RLS shows the owner only their own orders.
  const { data: order } = await s.supabase
    .from("orders")
    .select("id")
    .eq("id", parsed.data.orderId)
    .eq("status", "declined")
    .maybeSingle();
  if (!order) return { status: "error", message: "We couldn't find that order." };
  const outcome = await refundDeclinedOrder(order.id);
  if (outcome === "pending")
    return { status: "error", message: "Stripe is still not answering. Try again later." };
  return done("The customer gets a full refund.");
}
