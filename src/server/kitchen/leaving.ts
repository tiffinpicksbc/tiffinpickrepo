import "server-only";
import { eventDateLabel } from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import { stripe, stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

// When a kitchen leaves (leave_tiffin_picks() succeeded for its signed-in owner): refund the meals after its last
// day on Stripe and email each customer. Both are safe to repeat: Stripe's idempotency key makes a repeat return the
// same refund, and each email has its own key. The ledger entries come from Stripe's charge.refunded event.

/** Refunds every order of the kitchen still owed a leaving refund. Returns how many are still pending. */
export async function refundLeavingOrders(vendorId: string): Promise<number> {
  const db = createServiceClient();
  const { data: owed } = await db
    .from("orders")
    .select("id, exit_refund_cents, stripe_payment_intent_id")
    .eq("vendor_id", vendorId)
    .gt("exit_refund_cents", 0)
    .is("exit_refund_id", null)
    .not("stripe_payment_intent_id", "is", null);
  let pending = 0;
  for (const order of owed ?? []) {
    if (!stripeReady()) {
      pending++;
      continue;
    }
    try {
      const refund = await stripe().refunds.create(
        {
          payment_intent: order.stripe_payment_intent_id!,
          amount: order.exit_refund_cents,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: { order_id: order.id, reason: "kitchen_left" },
        },
        { idempotencyKey: `kitchen-left-${order.id}` },
      );
      await db.from("orders").update({ exit_refund_id: refund.id }).eq("id", order.id);
    } catch (e) {
      logError("kitchen leaving refund failed", { orderId: order.id, error: e });
      pending++;
    }
  }
  return pending;
}

/** Emails each customer whose order the kitchen's leaving changed, once per order. */
export async function emailLeavingCustomers(orderIds: string[]) {
  if (orderIds.length === 0) return;
  const db = createServiceClient();
  const { data: orders } = await db
    .from("orders")
    .select(
      "id, code, customer_id, status, exit_cancelled_meals, exit_refund_cents, stripe_payment_intent_id, vendors(business_name, leaving_on), deliveries(status)",
    )
    .in("id", orderIds)
    .is("exit_notified_at", null);
  for (const order of orders ?? []) {
    if (!order.customer_id) continue; // deleted their account
    const { data } = await db.auth.admin.getUserById(order.customer_id);
    const to = data.user?.email;
    if (!to || !order.vendors?.leaving_on) continue;
    const kitchen = order.vendors.business_name;
    const left = (order.deliveries ?? []).filter((d) => d.status === "scheduled").length;
    const lines = [
      `${kitchen} is leaving Tiffin Picks. Their last delivery day is ${eventDateLabel(order.vendors.leaving_on)}.`,
      left > 0
        ? `Your ${left === 1 ? "meal" : `${left} meals`} up to then still ${left === 1 ? "comes" : "come"} as scheduled.`
        : null,
      order.exit_cancelled_meals > 0
        ? order.stripe_payment_intent_id && order.exit_refund_cents > 0
          ? `Meals after that are cancelled, and you're refunded ${formatCents(order.exit_refund_cents)} to the card you paid with. Banks usually show it within 5 to 10 business days.`
          : "Meals after that are cancelled."
        : null,
      `Your order ${order.code}: ${site.url}/account/orders/${order.id}`,
      `Find another kitchen: ${site.url}/kitchens`,
      "Tiffin Picks brings customers and local kitchens together. The kitchen cooks and delivers your meals.",
    ];
    await sendEmail({
      to,
      subject: `${kitchen} is leaving Tiffin Picks`,
      idempotencyKey: `kitchen-leaving/${order.id}`,
      text: lines.filter(Boolean).join("\n\n"),
    });
    await db.from("orders").update({ exit_notified_at: new Date().toISOString() }).eq("id", order.id);
  }
}
