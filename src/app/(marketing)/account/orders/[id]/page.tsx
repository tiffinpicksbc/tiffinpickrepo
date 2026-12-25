import type { Metadata } from "next";
import Link from "next/link";
import { gstLabel } from "@/lib/marketplace/gst";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OrderActions, SkipMealButton } from "@/components/account/order-actions";
import { ReviewForm } from "@/components/account/review-form";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { clockLabel } from "@/lib/marketplace/listing";
import { AllergenList, AllergenNotice } from "@/components/demo/allergens";
import {
  dayAllergens,
  deliveryStatusLabel,
  etaLabel,
  hoursLabel,
  menuByDate,
  orderStatusLabel,
  phoneLabel,
} from "@/lib/marketplace/orders";
import { cancelWindowLabel, eventDateLabel } from "@/lib/validation/catering";
import { ISSUE_STATUS_LABELS, issueKindLabel } from "@/lib/validation/issues";
import { formatCents } from "@/lib/validation/menu";
import { customerReceipt } from "@/lib/marketplace/receipts";
import { ReceiptSection } from "@/components/receipt/receipt-section";
import { requireCustomer } from "@/server/account/auth";
import { liveKitchen, orderRules } from "@/server/kitchens";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const orderSchema = z.object({
  id: z.string(),
  code: z.string(),
  status: z.string(),
  kitchen_name: z.string(),
  kitchen_slug: z.string(),
  kitchen_phone: z.string(),
  plan_name: z.string().nullable(),
  what_is_in_a_meal: z.string().nullable(),
  meals: z.number(),
  customer_name: z.string(),
  delivery_phone: z.string(),
  delivery_city: z.string(),
  delivery_address: z.string(),
  delivery_notes: z.string().nullable(),
  subtotal_cents: z.number(),
  delivery_fee_cents: z.number(),
  tax_cents: z.number(),
  tax_rate_bps: z.number().nullable().optional(),
  gst_number: z.string().nullable().optional(),
  total_cents: z.number(),
  refunded_cents: z.number(),
  refund_if_cancelled: z.number().nullable(),
  last_meal_if_cancelled: z.string().nullable().optional(),
  meals_kept_if_cancelled: z.number().nullable().optional(),
  cancel_ends_on: z.string().nullable().optional(),
  is_gift: z.boolean(),
  catering_request_id: z.string().nullable().optional(),
  cancel_cutoff_hours: z.number().nullable().optional(),
  kitchen_leaving_on: z.string().nullable().optional(),
  exit_refund_cents: z.number().optional(),
  gift_from: z.string().nullable(),
  gift_email: z.string().nullable(),
  gift_message: z.string().nullable(),
  refund_pending: z.boolean(),
  paid_at: z.string().nullable().optional(),
  created_at: z.string(),
  cancel_refund_cents: z.number().nullable(),
  deliveries: z.array(
    z.object({
      id: z.string(),
      deliver_on: z.string(),
      window_start: z.string(),
      window_end: z.string(),
      status: z.string(),
      failure_reason: z.string().nullable(),
      eta_from: z.string().nullable(),
      eta_to: z.string().nullable(),
      courier_name: z.string().nullable(),
      changeable: z.boolean(),
    }),
  ),
});

/** Today's date in Vancouver plus `days`, as YYYY-MM-DD. */
const vancouverDate = (days = 0) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { done } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireCustomer(`/account/orders/${id}`);
  const { data } = await supabase.rpc("my_order", { p_order: id });
  const parsed = orderSchema.safeParse(data);
  if (!parsed.success) notFound();
  const order = parsed.data;
  const { data: issues } = await supabase
    .from("issues")
    .select("id, delivery_id, kind, status, refund_cents, resolution_note, created_at")
    .eq("order_id", order.id);
  const issueByMeal = new Map((issues ?? []).map((i) => [i.delivery_id, i]));
  // Meals the kitchen's closed days moved (RLS: customers read their own deliveries).
  const { data: closed } = await supabase
    .from("deliveries")
    .select("id")
    .eq("order_id", order.id)
    .eq("kitchen_closed", true);
  const closedDays = new Set((closed ?? []).map((c) => c.id));
  // This week's menu: the kitchen's dishes for each upcoming meal day (its public menu, next 14 days).
  const upcoming = order.deliveries.some((d) => d.status === "scheduled");
  const [kitchenPage, rules] = await Promise.all([
    upcoming ? liveKitchen(order.kitchen_slug) : null,
    orderRules(),
  ]);
  const cutoff = hoursLabel(rules.change_cutoff_hours);
  const menu = kitchenPage ? menuByDate(kitchenPage) : new Map<string, never[]>();
  const hasMenu = order.deliveries.some(
    (d) => d.status === "scheduled" && (menu.get(d.deliver_on)?.length ?? 0) > 0,
  );
  const delivered = order.deliveries.some((d) => d.status === "delivered");
  const { data: review } = delivered
    ? await supabase
        .from("reviews")
        .select("taste, portion, on_time, comment")
        .eq("order_id", order.id)
        .maybeSingle()
    : { data: null };

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16">
      <Link href="/account" className="text-sm font-semibold text-brand hover:underline">
        ← My orders
      </Link>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{order.kitchen_name}</h1>
        <span className="text-muted">Order {order.code}</span>
      </div>
      <p className="mt-1 font-semibold">{orderStatusLabel(order.status)}</p>
      {order.kitchen_leaving_on && (
        <p role="note" className="mt-3 rounded-xl border border-line bg-surface p-3 text-sm">
          {order.kitchen_name} is leaving Tiffin Picks. Their last delivery day is{" "}
          {eventDateLabel(order.kitchen_leaving_on)}.
          {!!order.exit_refund_cents &&
            ` Meals after that were cancelled and ${formatCents(order.exit_refund_cents)} refunded.`}{" "}
          <Link href="/kitchens" className="font-semibold text-brand underline">
            Find another kitchen
          </Link>
        </p>
      )}
      {order.cancel_cutoff_hours &&
        ["awaiting_kitchen", "active"].includes(order.status) &&
        order.refund_if_cancelled === null && (
          <p className="mt-2 text-sm">
            Free cancellation closed {cancelWindowLabel(order.cancel_cutoff_hours)} before the delivery. For
            any change, call the kitchen at{" "}
            <a className="font-semibold text-brand underline" href={`tel:${order.kitchen_phone}`}>
              {phoneLabel(order.kitchen_phone)}
            </a>
            .
          </p>
        )}
      {order.catering_request_id && (
        <p className="mt-1 text-sm">
          {order.plan_name}.{" "}
          <Link
            href={`/account/catering/${order.catering_request_id}`}
            className="font-semibold text-brand underline"
          >
            Your request and the quote
          </Link>
        </p>
      )}
      {done === "reported" && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          Thanks for telling us. We&apos;ve passed it to the kitchen, which decides under its own policy and
          answers you by email.
        </p>
      )}
      {done === "skipped" && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          Skipped. That meal now comes at the end of your plan.
        </p>
      )}
      {order.cancel_ends_on && (
        <p role="note" className="mt-3 rounded-xl border border-line bg-surface p-3 text-sm">
          You cancelled this plan. Your last meal is on {eventDateLabel(order.cancel_ends_on)}; the meals
          after that were cancelled
          {order.cancel_refund_cents ? ` and ${formatCents(order.cancel_refund_cents)} refunded` : ""}.
        </p>
      )}
      {done === "cancelled" && order.status === "cancelled" && !order.refund_pending && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          Cancelled.
          {order.cancel_refund_cents
            ? ` ${formatCents(order.cancel_refund_cents)} is on its way back to your card. It usually arrives in 5 to 10 business days.`
            : ""}
        </p>
      )}
      {order.status === "awaiting_kitchen" && (
        <p className="mt-1 text-muted">
          You&apos;ve paid. Waiting for the kitchen to accept the order; kitchens usually answer within a day.
          Once it accepts, we email you the confirmation and your receipt. If it can&apos;t take yours, you
          get a full refund.
        </p>
      )}

      <section aria-labelledby="meals-heading" className="mt-8">
        <h2 id="meals-heading" className="text-xl font-bold">
          Meals
        </h2>
        {hasMenu && (
          <p className="mt-2 text-sm text-muted">
            The kitchen&apos;s menu is shown for the days it has set one. Don&apos;t fancy a day? Skip it, up
            to {cutoff} before, and it&apos;s added at the end of your plan.
          </p>
        )}
        {hasMenu && <AllergenNotice className="mt-1" />}
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
          {order.deliveries.map((d) => {
            const eta = etaLabel(d.eta_from, d.eta_to);
            return (
              <li key={d.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                <div>
                  <p className="font-semibold">{dayLabel(d.deliver_on)}</p>
                  <p className="text-sm text-muted">
                    {clockLabel(d.window_start)}–{clockLabel(d.window_end)}
                  </p>
                  {d.status === "scheduled" && (menu.get(d.deliver_on)?.length ?? 0) > 0 && (
                    <div className="mt-1 text-sm">
                      <p>
                        <span className="font-semibold">On the menu: </span>
                        {menu
                          .get(d.deliver_on)!
                          .map((dish) => dish.name)
                          .join(", ")}
                      </p>
                      <AllergenList
                        allergens={dayAllergens(menu.get(d.deliver_on)!)}
                        className="text-muted"
                      />
                    </div>
                  )}
                  {d.status === "out_for_delivery" && (
                    <p className="mt-1 text-sm">
                      {d.courier_name && <>{d.courier_name} is on the way. </>}
                      {eta && <>{eta}. </>}
                      Questions? Call the kitchen at{" "}
                      <a className="font-semibold text-brand underline" href={`tel:${order.kitchen_phone}`}>
                        {phoneLabel(order.kitchen_phone)}
                      </a>
                      .
                    </p>
                  )}
                  {d.status === "failed" && d.failure_reason && (
                    <p className="mt-1 text-sm text-muted">Kitchen&apos;s note: {d.failure_reason}</p>
                  )}
                  {issueByMeal.has(d.id) ? (
                    <p className="mt-1 text-sm">
                      Problem reported ({issueKindLabel(issueByMeal.get(d.id)!.kind).toLowerCase()}):{" "}
                      {ISSUE_STATUS_LABELS[issueByMeal.get(d.id)!.status]}
                      {issueByMeal.get(d.id)!.refund_cents
                        ? `, ${formatCents(issueByMeal.get(d.id)!.refund_cents!)} refunded`
                        : ""}
                      .
                      {issueByMeal.get(d.id)!.resolution_note && (
                        <span className="mt-1 block text-muted">
                          Kitchen&apos;s note: {issueByMeal.get(d.id)!.resolution_note}
                        </span>
                      )}
                    </p>
                  ) : (
                    ["out_for_delivery", "delivered", "failed"].includes(d.status) && (
                      <Link
                        href={`/account/orders/${order.id}/report?meal=${d.id}`}
                        className="mt-1 inline-block text-sm font-semibold text-brand underline"
                      >
                        Report a problem
                      </Link>
                    )
                  )}
                  {d.changeable && (
                    <SkipMealButton orderId={order.id} deliveryId={d.id} label={dayLabel(d.deliver_on)} />
                  )}
                </div>
                <span
                  className={cn(
                    "text-sm font-semibold",
                    d.status === "delivered" || d.status === "out_for_delivery" ? "text-brand" : "text-muted",
                    d.status === "failed" && "text-danger",
                  )}
                >
                  {closedDays.has(d.id) ? "Kitchen closed, moved to the end" : deliveryStatusLabel(d.status)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {delivered && (
        <section aria-labelledby="review-heading" className="mt-8 rounded-2xl border border-line p-4 sm:p-5">
          <h2 id="review-heading" className="text-xl font-bold">
            {review ? "Your review" : "Rate this kitchen"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            From 1 (poor) to 5 (great). It helps other customers choose.
          </p>
          <div className="mt-4">
            <ReviewForm
              orderId={order.id}
              existing={
                review
                  ? {
                      taste: review.taste,
                      portion: review.portion,
                      onTime: review.on_time,
                      comment: review.comment ?? "",
                    }
                  : null
              }
            />
          </div>
        </section>
      )}

      {(order.refund_if_cancelled !== null || order.refund_pending) && (
        <section aria-labelledby="changes-heading" className="mt-8 rounded-2xl border border-line p-4 sm:p-5">
          <h2 id="changes-heading" className="text-xl font-bold">
            Change your plan
          </h2>
          <p className="mt-1 text-sm text-muted">
            Skip a meal above, pause or cancel. Changes close {cutoff} before a delivery.
          </p>
          <div className="mt-4">
            <OrderActions
              orderId={order.id}
              status={order.status}
              refundIfCancelled={
                order.refund_if_cancelled === null ? null : formatCents(order.refund_if_cancelled)
              }
              refundPending={order.refund_pending}
              keepsUntil={order.last_meal_if_cancelled ? eventDateLabel(order.last_meal_if_cancelled) : null}
              keptMeals={order.meals_kept_if_cancelled ?? 0}
              today={vancouverDate()}
              maxDate={vancouverDate(60)}
              catering={!!order.catering_request_id}
              cutoff={cutoff}
            />
          </div>
        </section>
      )}

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <section aria-labelledby="plan-heading" className="rounded-2xl border border-line p-4">
          <h2 id="plan-heading" className="font-bold">
            Plan
          </h2>
          <p className="mt-2">
            {order.plan_name} · {order.meals} {order.meals === 1 ? "meal" : "meals"}
          </p>
          {order.what_is_in_a_meal && <p className="text-sm text-muted">{order.what_is_in_a_meal}</p>}
          <dl className="mt-3 space-y-1 text-sm">
            <Row label="Food" value={formatCents(order.subtotal_cents)} />
            <Row label="Delivery" value={formatCents(order.delivery_fee_cents)} />
            {order.tax_cents > 0 && (
              <Row label={gstLabel(order.tax_rate_bps)} value={formatCents(order.tax_cents)} />
            )}
            <Row label="Total paid" value={formatCents(order.total_cents)} strong />
            {order.refunded_cents > 0 && <Row label="Refunded" value={formatCents(order.refunded_cents)} />}
          </dl>
        </section>
        <section aria-labelledby="address-heading" className="rounded-2xl border border-line p-4">
          <h2 id="address-heading" className="font-bold">
            Delivery
          </h2>
          <p className="mt-2">{order.customer_name}</p>
          <p className="text-sm">{withCity(order.delivery_address, shortCityLabel(order.delivery_city))}</p>
          <p className="text-sm text-muted">{phoneLabel(order.delivery_phone)}</p>
          {order.delivery_notes && <p className="mt-2 text-sm text-muted">Note: {order.delivery_notes}</p>}
          {order.is_gift && (
            <p className="mt-2 text-sm">
              Gift from {order.gift_from}
              {order.gift_email && <> · for {order.gift_email}</>}
              {order.gift_message && (
                <span className="block text-muted">&ldquo;{order.gift_message}&rdquo;</span>
              )}
            </p>
          )}
          <p className="mt-3 text-sm">
            Kitchen:{" "}
            <a className="font-semibold text-brand underline" href={`tel:${order.kitchen_phone}`}>
              {phoneLabel(order.kitchen_phone)}
            </a>
          </p>
        </section>
      </div>

      <section aria-labelledby="receipt-heading" className="mt-8">
        <h2 id="receipt-heading" className="text-xl font-bold">
          Receipt
        </h2>
        {/* On screen from payment on; the email with it goes out when the kitchen accepts (founder, 2026-12-24). */}
        <p className="mt-1 text-sm text-muted">
          {order.status === "awaiting_kitchen"
            ? "We also email it to you once the kitchen accepts your order."
            : order.status === "declined"
              ? "The kitchen declined this order, so the payment is refunded."
              : "We emailed you this receipt when the kitchen accepted your order."}
        </p>
        <ReceiptSection receipt={customerReceipt(order)} />
      </section>
    </div>
  );
}

/** "101 Main St, Surrey", without adding the city again when the address already ends with it. */
function withCity(address: string, city: string): string {
  return address.trim().toLowerCase().endsWith(city.toLowerCase()) ? address : `${address}, ${city}`;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
