import "server-only";
import type Stripe from "stripe";
import { site } from "@/lib/site";
import { formatCents } from "@/lib/validation/menu";
import { sendEmail } from "@/server/email";
import { stripe } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

// Webhook handlers for orders. Every one is safe to run twice: the database functions record each Stripe
// object once. A thrown error makes the webhook answer 500 so Stripe retries.

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

/** checkout.session.completed / async_payment_succeeded: the customer paid. */
export async function handleCheckoutPaid(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId || session.payment_status !== "paid") return;
  const paymentIntentId = idOf(session.payment_intent);
  if (!paymentIntentId) throw new Error(`session ${session.id} has no payment intent`);
  const pi = await stripe().paymentIntents.retrieve(paymentIntentId);
  const chargeId = idOf(pi.latest_charge);
  if (!chargeId) throw new Error(`payment intent ${pi.id} has no charge`);

  const db = createServiceClient();
  const first = check(
    await db.rpc("mark_order_paid", {
      p_order: orderId,
      p_session: session.id,
      p_payment_intent: pi.id,
      p_charge: chargeId,
      p_amount: session.amount_total ?? -1,
    }),
    "mark_order_paid",
  );
  const email = session.customer_details?.email ?? session.customer_email;
  // Sent on the first delivery of the event only; Resend's idempotency key covers a crash in between.
  if (first && email) await sendOrderConfirmation(orderId, email);
  if (first) await sendGiftNotice(orderId);
}

/** Tells a gift's recipient that meals are on the way, when the buyer gave their email. Once per order. */
export async function sendGiftNotice(orderId: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "is_gift, gift_from, gift_email, gift_message, gift_notified_at, plan_name, meals, vendors(business_name), deliveries(deliver_on)",
    )
    .eq("id", orderId)
    .single();
  if (!order?.is_gift || !order.gift_email || order.gift_notified_at) return;
  const kitchen = order.vendors?.business_name ?? "a local kitchen";
  const first = (order.deliveries ?? []).map((d) => d.deliver_on).sort()[0];
  const sent = await sendEmail({
    to: order.gift_email,
    subject: `${order.gift_from} sent you home-style meals`,
    idempotencyKey: `gift-notice/${orderId}`,
    text: [
      `${order.gift_from} sent you ${order.meals} ${order.meals === 1 ? "meal" : "meals"} (${order.plan_name ?? "a tiffin plan"}) from ${kitchen}, through Tiffin Picks.`,
      order.gift_message ? `Their message: "${order.gift_message}"` : null,
      first
        ? `The kitchen plans to bring the first one on ${new Date(`${first}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}, once it confirms the order. ${order.gift_from} can tell you more.`
        : null,
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
  if (sent.sent) {
    await db.from("orders").update({ gift_notified_at: new Date().toISOString() }).eq("id", orderId);
  }
}

/** checkout.session.expired: never paid, so the held meal slots go back. */
export async function handleCheckoutExpired(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) return;
  check(await createServiceClient().rpc("cancel_unpaid_order", { p_order: orderId }), "cancel_unpaid_order");
}

/** charge.refunded: records each refund on the charge, and the commission returned with it, once. */
export async function handleChargeRefunded(charge: Stripe.Charge) {
  const paymentIntentId = idOf(charge.payment_intent);
  if (!paymentIntentId) return;
  const db = createServiceClient();
  const record = (args: {
    refund: string | null;
    amount: number;
    feeRefund: string | null;
    feeAmount: number;
  }) =>
    db.rpc("record_refund", {
      p_payment_intent: paymentIntentId,
      p_refund: args.refund as string,
      p_amount: args.amount,
      p_fee_refund: args.feeRefund as string,
      p_fee_amount: args.feeAmount,
      p_refunded_total: charge.amount_refunded,
    });

  for await (const refund of stripe().refunds.list({ charge: charge.id, limit: 100 })) {
    if (refund.status === "failed" || refund.status === "canceled") continue;
    // A refund Tiffin Picks pays itself (goodwill, or customer fraud when the kitchen delivered properly) is not
    // taken back from the kitchen, so it is not on the kitchen's ledger; the order's refunded total still moves.
    const borneByPlatform = refund.metadata?.borne_by === "platform";
    check(
      await record({
        refund: borneByPlatform ? null : refund.id,
        amount: refund.amount,
        feeRefund: null,
        feeAmount: 0,
      }),
      "record_refund",
    );
  }
  const fee = idOf(charge.application_fee);
  if (fee) {
    for await (const feeRefund of stripe().applicationFees.listRefunds(fee, { limit: 100 })) {
      check(
        await record({ refund: null, amount: 0, feeRefund: feeRefund.id, feeAmount: feeRefund.amount }),
        "record_refund (fee)",
      );
    }
  }
}

/** charge.dispute.created: a chargeback. The kitchen is accountable for chargebacks it causes. */
export async function handleDisputeCreated(dispute: Stripe.Dispute) {
  const paymentIntentId = idOf(dispute.payment_intent);
  if (!paymentIntentId) return;
  check(
    await createServiceClient().rpc("record_dispute", {
      p_payment_intent: paymentIntentId,
      p_dispute: dispute.id,
      p_amount: dispute.amount,
    }),
    "record_dispute",
  );
}

/** Plain email: what was ordered, when meals start, and where to follow the order. */
export async function sendOrderConfirmation(orderId: string, to: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select("code, plan_name, meals, total_cents, vendors(business_name), deliveries(deliver_on)")
    .eq("id", orderId)
    .single();
  if (!order) return;
  const days = (order.deliveries ?? []).map((d) => d.deliver_on).sort();
  const first = days[0]
    ? new Date(`${days[0]}T12:00:00Z`).toLocaleDateString("en-CA", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      })
    : null;
  const kitchen = order.vendors?.business_name ?? "the kitchen";
  await sendEmail({
    to,
    subject: `Order ${order.code}: ${kitchen} has your order`,
    idempotencyKey: `order-confirmation/${orderId}`,
    text: [
      `Thanks for your order. You paid ${formatCents(order.total_cents)} for ${order.plan_name ?? "your plan"} (${order.meals} ${order.meals === 1 ? "meal" : "meals"}) from ${kitchen}.`,
      `${kitchen} confirms new orders, usually within a day. If it can't take yours, you get a full refund.${first ? ` Your first meal is planned for ${first}.` : ""}`,
      `Follow your order, and see each meal: ${site.url}/account/orders/${orderId}`,
      "Tiffin Picks brings customers and local kitchens together. The kitchen cooks and delivers your meals.",
    ].join("\n\n"),
  });
}
