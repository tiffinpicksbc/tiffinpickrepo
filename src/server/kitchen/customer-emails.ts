import "server-only";
import { phoneLabel } from "@/lib/marketplace/kitchen-orders";
import { formatCents } from "@/lib/validation/menu";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import { createServiceClient } from "@/server/supabase/service";

// Emails to the customer when the kitchen declines an order or sends a meal out. Called only after the signed-in
// owner's database function succeeded. sendEmail never throws, and each email has its own idempotency key, so a
// retried action never emails twice.

const FOOTER =
  "Tiffin Picks brings customers and local kitchens together. The kitchen cooks and delivers your meals.";

async function customerEmail(db: ReturnType<typeof createServiceClient>, customerId: string) {
  const { data } = await db.auth.admin.getUserById(customerId);
  return data.user?.email ?? null;
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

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
