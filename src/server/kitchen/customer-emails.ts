import "server-only";
import { phoneLabel } from "@/lib/marketplace/kitchen-orders";
import { firstDayLabel, orderConfirmedEmail } from "@/lib/marketplace/order-email";
import { customerReceipt, receiptText } from "@/lib/marketplace/receipts";
import { cancelWindowLabel, timeLabel } from "@/lib/validation/catering";
import { orderRules } from "@/server/kitchens";
import { formatCents } from "@/lib/validation/menu";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import { createServiceClient } from "@/server/supabase/service";

// Emails to the customer when the kitchen accepts or declines an order or sends a meal out. Called only after the signed-in
// owner's database function succeeded. sendEmail never throws, and each email has its own idempotency key, so a
// retried action never emails twice.

const FOOTER =
  "Tiffin Picks brings customers and local kitchens together. The kitchen cooks and delivers your meals.";

async function customerEmail(db: ReturnType<typeof createServiceClient>, customerId: string | null) {
  // A customer who deleted their account has no email left to send to.
  if (!customerId) return null;
  const { data } = await db.auth.admin.getUserById(customerId);
  return data.user?.email ?? null;
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

/** Once the kitchen accepts: the confirmation with the receipt (founder, 2026-12-24: the receipt goes out then). */
export async function emailOrderAccepted(orderId: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "code, customer_id, status, plan_name, meals, total_cents, catering_quote_id, cancel_cutoff_hours, subtotal_cents, delivery_fee_cents, tax_cents, tax_rate_bps, gst_number, credit_cents, refunded_cents, paid_at, created_at, vendors(business_name), deliveries(deliver_on, window_end)",
    )
    .eq("id", orderId)
    .single();
  if (!order || order.status !== "active") return;
  const to = await customerEmail(db, order.customer_id);
  if (!to) return;
  const kitchen = order.vendors?.business_name ?? "The kitchen";
  const days = (order.deliveries ?? []).map((d) => d.deliver_on).sort();
  const by = order.deliveries?.[0]?.window_end?.slice(0, 5);
  const email = orderConfirmedEmail({
    code: order.code,
    kitchen,
    planName: order.plan_name,
    meals: order.meals,
    firstDay: days[0] ? firstDayLabel(days[0]) : null,
    orderUrl: `${site.url}/account/orders/${orderId}`,
    changeCutoffHours: (await orderRules()).change_cutoff_hours,
    catering: order.catering_quote_id
      ? { by: by ? timeLabel(by) : null, cancelWindow: cancelWindowLabel(order.cancel_cutoff_hours ?? 24) }
      : null,
    receipt: receiptText(customerReceipt({ ...order, kitchen_name: kitchen })),
  });
  await sendEmail({ to, idempotencyKey: `order-accepted/${orderId}`, ...email });
}

export async function emailOrderDeclined(orderId: string) {
  const db = createServiceClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "code, customer_id, status, decline_reason, total_cents, stripe_payment_intent_id, vendors(business_name)",
    )
    .eq("id", orderId)
    .single();
  if (!order || order.status !== "declined") return;
  const to = await customerEmail(db, order.customer_id);
  if (!to) return;
  const kitchen = order.vendors?.business_name ?? "The kitchen";
  await sendEmail({
    to,
    subject: `Order ${order.code}: ${kitchen} can't take this order`,
    idempotencyKey: `order-declined/${orderId}`,
    text: [
      `Sorry, ${kitchen} can't take your order ${order.code}. They said: "${order.decline_reason}"`,
      order.stripe_payment_intent_id
        ? `You get a full refund of ${formatCents(order.total_cents)} to the card you paid with. Banks usually show it within 5 to 10 business days.`
        : "No payment was taken.",
      `See your order: ${site.url}/account/orders/${orderId}`,
      `Find another kitchen: ${site.url}/kitchens`,
      FOOTER,
    ].join("\n\n"),
  });
}

export async function emailOutForDelivery(deliveryId: string) {
  const db = createServiceClient();
  const { data: d } = await db
    .from("deliveries")
    .select(
      "order_id, status, courier_name, eta_from, eta_to, orders(code, customer_id, vendors(business_name, phone))",
    )
    .eq("id", deliveryId)
    .single();
  if (!d || d.status !== "out_for_delivery" || !d.orders || !d.eta_from || !d.eta_to) return;
  const to = await customerEmail(db, d.orders.customer_id);
  if (!to) return;
  const kitchen = d.orders.vendors?.business_name ?? "Your kitchen";
  const phone = d.orders.vendors?.phone;
  await sendEmail({
    to,
    subject: `Your meal from ${kitchen} is on the way`,
    idempotencyKey: `out-for-delivery/${deliveryId}`,
    text: [
      `${d.courier_name} is bringing your meal from ${kitchen} (order ${d.orders.code}). Expect it between ${time(d.eta_from)} and ${time(d.eta_to)}.`,
      phone ? `Questions about the delivery? Call ${kitchen} at ${phoneLabel(phone)}.` : "",
      `See your order: ${site.url}/account/orders/${d.order_id}`,
      FOOTER,
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
}

const longDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * The kitchen closed a date: each customer whose meal that day was moved (skip_meals_on_closed_date()) is told
 * once, with the new date. Returns how many meals were moved.
 */
export async function emailKitchenClosed(vendorId: string, closedOn: string): Promise<number> {
  const db = createServiceClient();
  const { data: moved } = await db
    .from("deliveries")
    .select("id, order_id, orders(code, customer_id, vendors(business_name))")
    .eq("vendor_id", vendorId)
    .eq("deliver_on", closedOn)
    .eq("kitchen_closed", true);
  for (const d of moved ?? []) {
    if (!d.orders) continue;
    const to = await customerEmail(db, d.orders.customer_id);
    if (!to) continue;
    const { data: last } = await db
      .from("deliveries")
      .select("deliver_on")
      .eq("order_id", d.order_id)
      .eq("status", "scheduled")
      .order("deliver_on", { ascending: false })
      .limit(1)
      .maybeSingle();
    const kitchen = d.orders.vendors?.business_name ?? "Your kitchen";
    // No room to add it back yet (the kitchen is full for weeks): the meal is still owed.
    const { data: owed } = await db.rpc("meals_owed", { p_order: d.order_id });
    await sendEmail({
      to,
      subject: `Order ${d.orders.code}: no delivery on ${longDay(closedOn)}`,
      idempotencyKey: `kitchen-closed/${d.id}`,
      text: [
        `${kitchen} is closed on ${longDay(closedOn)}, so there is no meal that day.`,
        (owed ?? 0) > 0
          ? "You don't lose it: the kitchen is fully booked for the coming weeks, so we couldn't move it to a new day yet. It stays paid for, and if you cancel, it is refunded."
          : last
            ? `You don't lose it: it's added at the end of your plan, now on ${longDay(last.deliver_on)}.`
            : "You don't lose it: it's added at the end of your plan.",
        `See your meals: ${site.url}/account/orders/${d.order_id}`,
        FOOTER,
      ].join("\n\n"),
    });
  }
  return moved?.length ?? 0;
}
