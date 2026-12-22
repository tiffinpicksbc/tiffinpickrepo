import "server-only";
import Stripe from "stripe";
import { logError } from "@/lib/log";
import { createServiceClient } from "@/server/supabase/service";
import { stripe, stripeReady } from "@/server/stripe/client";

export type RefundOutcome = "not_needed" | "requested" | "pending";

/**
 * Refunds a declined order in full through Stripe (destination charge: the transfer to the kitchen and our fee
 * come back too), then records Stripe's refund on the order. Safe to call any number of times: it acts only
 * while the order's refund is pending, Stripe's idempotency key makes repeats return the same refund, and a
 * charge that is already refunded is recorded instead of refunded again. The ledger entry comes from Stripe's
 * charge.refunded event (webhook), not from here.
 *
 * Call only after the signed-in owner's decline_order() succeeded for this order.
 */
export async function refundDeclinedOrder(orderId: string): Promise<RefundOutcome> {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select("status, decline_refund_status, stripe_payment_intent_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.status !== "declined") return "pending";
  if (order.decline_refund_status !== "pending") {
    return order.decline_refund_status === "requested" ? "requested" : "not_needed";
  }
  const paymentIntent = order.stripe_payment_intent_id;
  if (!paymentIntent || !stripeReady()) return "pending";

  let refundId: string | undefined;
  try {
    const refund = await stripe().refunds.create(
      { payment_intent: paymentIntent, reverse_transfer: true, refund_application_fee: true },
      { idempotencyKey: `decline-${orderId}` },
    );
    refundId = refund.id;
  } catch (e) {
    if (e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "charge_already_refunded") {
      const existing = await stripe()
        .refunds.list({ payment_intent: paymentIntent, limit: 1 })
        .catch(() => null);
      refundId = existing?.data[0]?.id;
    } else {
      logError("decline refund failed", { orderId, error: e });
    }
  }
  if (!refundId) return "pending";

  const { error } = await db.rpc("record_decline_refund", { p_order: orderId, p_refund_id: refundId });
  if (error) {
    // Stripe has the refund; the next call records it (same idempotency key, same refund).
    logError("recording decline refund failed", { orderId, error });
    return "pending";
  }
  return "requested";
}
