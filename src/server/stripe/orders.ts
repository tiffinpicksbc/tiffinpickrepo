import "server-only";
import type Stripe from "stripe";
import { site } from "@/lib/site";
import { cancelWindowLabel, eventDateLabel, timeLabel } from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { logError } from "@/lib/log";
import { customerReceipt, kitchenReceipt, receiptText } from "@/lib/marketplace/receipts";
import { sendEmail } from "@/server/email";
import { stripe } from "@/server/stripe/client";
import { takeBack } from "@/server/stripe/kitchen-money";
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
  if (first) await sendKitchenNewOrder(orderId);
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

/** charge.dispute.created: the customer disputed the payment with their bank. Recorded, and the kitchen told. */
export async function handleDisputeCreated(dispute: Stripe.Dispute) {
  const paymentIntentId = idOf(dispute.payment_intent);
  if (!paymentIntentId) return;
  const known = check(
    await createServiceClient().rpc("record_dispute", {
      p_payment_intent: paymentIntentId,
      p_dispute: dispute.id,
      p_amount: dispute.amount,
    }),
    "record_dispute",
  );
  if (known) await emailKitchenDispute(paymentIntentId, dispute);
}

/**
 * charge.dispute.closed: a lost chargeback is the kitchen's (founder, 2026-12-22: the order is between the kitchen
 * and the customer). The amount the bank took and its fee are taken back from the kitchen's transfers, so they come
 * off its payouts and its ledger still matches Stripe. A won or withdrawn dispute changes nothing.
 */
export async function handleDisputeClosed(dispute: Stripe.Dispute) {
  if (dispute.status !== "lost") return;
  const paymentIntentId = idOf(dispute.payment_intent);
  if (!paymentIntentId) return;
  const { data: order } = await createServiceClient()
    .from("orders")
    .select("id, code, vendor_id")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();
  if (!order) return;
  const lost = disputeCost(dispute);
  if (lost <= 0) return;
  const taken = await takeBack({
    vendorId: order.vendor_id,
    orderId: order.id,
    amount: lost,
    note: `Chargeback lost on order ${order.code} (amount and bank fee)`,
    key: `dispute-${dispute.id}`,
    actorId: null,
  });
  if (taken < lost) {
    logError("stripe.dispute_take_back_short", {
      dispute: dispute.id,
      lost,
      taken,
      vendorId: order.vendor_id,
    });
  }
}

/** What a dispute cost the platform: the amount withdrawn plus fees, less anything reinstated. */
export function disputeCost(dispute: Pick<Stripe.Dispute, "balance_transactions">): number {
  return -dispute.balance_transactions.reduce((sum, bt) => sum + bt.net, 0);
}

async function emailKitchenDispute(paymentIntentId: string, dispute: Stripe.Dispute) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select("code, vendors(owner_id)")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();
  const ownerId = order?.vendors?.owner_id;
  if (!order || !ownerId) return;
  const { data: owner } = await db.auth.admin.getUserById(ownerId);
  const to = owner?.user?.email;
  if (!to) return;
  const due = dispute.evidence_details?.due_by
    ? new Date(dispute.evidence_details.due_by * 1000).toLocaleDateString("en-CA", {
        month: "long",
        day: "numeric",
        timeZone: "America/Vancouver",
      })
    : null;
  await sendEmail({
    to,
    subject: `The customer disputed the payment for order ${order.code}`,
    idempotencyKey: `kitchen-dispute/${dispute.id}`,
    text: [
      `The customer asked their bank to reverse the ${formatCents(dispute.amount)} payment for order ${order.code}.`,
      "If the bank decides against the order, that amount and the bank's dispute fee come off your payouts.",
      `If you delivered the meals, send what shows it (delivery times, drop-off photos, messages with the customer) to ${site.contactEmail}${due ? ` by ${due}` : ""}, and we'll send it to the bank to contest the dispute.`,
    ].join("\n\n"),
  });
}

/** Plain email: what was ordered, when meals start, and where to follow the order. */
export async function sendOrderConfirmation(orderId: string, to: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "code, plan_name, meals, total_cents, catering_quote_id, cancel_cutoff_hours, subtotal_cents, delivery_fee_cents, tax_cents, refunded_cents, paid_at, created_at, vendors(business_name), deliveries(deliver_on, window_end)",
    )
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
  // The receipt goes out with the confirmation, so nobody has to print or ask for one (founder, 2026-12-24).
  const receipt = receiptText(customerReceipt({ ...order, kitchen_name: kitchen }));
  if (order.catering_quote_id) {
    const by = order.deliveries?.[0]?.window_end?.slice(0, 5);
    await sendEmail({
      to,
      subject: `Booking ${order.code}: ${kitchen} has your catering booking`,
      idempotencyKey: `order-confirmation/${orderId}`,
      text: [
        `Thanks for booking. You paid ${formatCents(order.total_cents)} for ${order.plan_name ?? "catering"} from ${kitchen}${first ? `, for ${first}${by ? ` by ${timeLabel(by)}` : ""}` : ""}.`,
        `${kitchen} confirms the booking. If it can't take it, you get a full refund and can pick another quote.`,
        `Follow your booking: ${site.url}/account/orders/${orderId}`,
        `Your booking is with ${kitchen}, which cooks and delivers the food. If something is wrong, report it on your booking page: ${kitchen} decides what to do under its own policy and answers you. You can cancel up to ${cancelWindowLabel(order.cancel_cutoff_hours ?? 24)} before the delivery for a full refund; after that, talk to the kitchen.`,
        receipt,
        "Tiffin Picks brings customers and local kitchens together.",
      ].join("\n\n"),
    });
    return;
  }
  await sendEmail({
    to,
    subject: `Order ${order.code}: ${kitchen} has your order`,
    idempotencyKey: `order-confirmation/${orderId}`,
    text: [
      `Thanks for your order. You paid ${formatCents(order.total_cents)} for ${order.plan_name ?? "your plan"} (${order.meals} ${order.meals === 1 ? "meal" : "meals"}) from ${kitchen}.`,
      `${kitchen} confirms new orders, usually within a day. If it can't take yours, you get a full refund.${first ? ` Your first meal is planned for ${first}.` : ""}`,
      `Follow your order, and see each meal: ${site.url}/account/orders/${orderId}`,
      `Your order is with ${kitchen}, which cooks and delivers your meals. If something is wrong with a meal, report it on your order page: ${kitchen} decides what to do under its own policy and answers you. You can change or cancel meals up to 12 hours before their delivery window; cancelling refunds every meal not yet on its way.`,
      receipt,
      "Tiffin Picks brings customers and local kitchens together.",
    ].join("\n\n"),
  });
}

/** Tells the kitchen's owner about a new paid order: what was bought, for whom and when, and what it earns. */
export async function sendKitchenNewOrder(orderId: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "code, plan_name, meals, total_cents, commission_cents, customer_name, delivery_city, catering_quote_id, subtotal_cents, delivery_fee_cents, tax_cents, refunded_cents, paid_at, created_at, vendors(owner_id, business_name), deliveries(deliver_on, window_end)",
    )
    .eq("id", orderId)
    .single();
  const ownerId = order?.vendors?.owner_id;
  if (!order || !ownerId) return;
  const { data: owner } = await db.auth.admin.getUserById(ownerId);
  const to = owner?.user?.email;
  if (!to) return;
  const first = (order.deliveries ?? []).map((d) => d.deliver_on).sort()[0];
  // The kitchen's copy of the receipt: what the customer paid, our commission and what the kitchen earns.
  const receipt = receiptText(kitchenReceipt(order, order.vendors?.business_name ?? "Your kitchen"));
  if (order.catering_quote_id) {
    const by = order.deliveries?.[0]?.window_end?.slice(0, 5);
    await sendEmail({
      to,
      subject: `Catering booked, ${order.code}: please confirm it`,
      idempotencyKey: `kitchen-new-order/${orderId}`,
      text: [
        `${order.customer_name} accepted your quote and paid ${formatCents(order.total_cents)} for ${order.plan_name ?? "catering"}, delivered in ${order.delivery_city}${first ? ` on ${eventDateLabel(first)}${by ? ` by ${timeLabel(by)}` : ""}` : ""}.`,
        `You earn ${formatCents(order.total_cents - order.commission_cents)} after our commission, paid out once you've delivered it.`,
        `Confirm it (or decline it, which refunds the customer in full), and see the address and phone number: ${site.url}/kitchen/orders`,
        "The booking is between you and the customer: you cook and deliver it, answer any problem under your own policy, and refunds, chargebacks and their fees for it come off your payouts.",
        receipt,
      ].join("\n\n"),
    });
    return;
  }
  await sendEmail({
    to,
    subject: `New order ${order.code}: please accept or decline it`,
    idempotencyKey: `kitchen-new-order/${orderId}`,
    text: [
      `${order.customer_name} paid ${formatCents(order.total_cents)} for ${order.plan_name ?? "a plan"} (${order.meals} ${order.meals === 1 ? "meal" : "meals"}), delivered in ${order.delivery_city}.${first ? ` The first meal is planned for ${new Date(`${first}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}.` : ""}`,
      `You earn ${formatCents(order.total_cents - order.commission_cents)} after our commission, paid out for meals you deliver.`,
      `Accept or decline it, and see the delivery details: ${site.url}/kitchen/orders`,
      "The order is between you and the customer: you cook and deliver it, answer any problem with a meal under your own policy, and refunds, chargebacks and their fees for this order come off your payouts.",
      receipt,
    ].join("\n\n"),
  });
}
