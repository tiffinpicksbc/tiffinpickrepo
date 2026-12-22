import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { clockLabel } from "@/lib/marketplace/listing";
import { deliveryStatusLabel, etaLabel, orderStatusLabel, phoneLabel } from "@/lib/marketplace/orders";
import { formatCents } from "@/lib/validation/menu";
import { requireCustomer } from "@/server/account/auth";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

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
  total_cents: z.number(),
  refunded_cents: z.number(),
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
    }),
  ),
});

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export default async function OrderPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireCustomer(`/account/orders/${id}`);
  const { data } = await supabase.rpc("my_order", { p_order: id });
  const parsed = orderSchema.safeParse(data);
  if (!parsed.success) notFound();
  const order = parsed.data;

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
      {order.status === "awaiting_kitchen" && (
        <p className="mt-1 text-muted">
          You&apos;ve paid. The kitchen confirms new orders, usually within a day. If it can&apos;t take
          yours, you get a full refund.
        </p>
      )}

      <section aria-labelledby="meals-heading" className="mt-8">
        <h2 id="meals-heading" className="text-xl font-bold">
          Meals
        </h2>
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
                </div>
                <span
                  className={cn(
                    "text-sm font-semibold",
                    d.status === "delivered" || d.status === "out_for_delivery" ? "text-brand" : "text-muted",
                    d.status === "failed" && "text-danger",
                  )}
                >
                  {deliveryStatusLabel(d.status)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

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
            {order.tax_cents > 0 && <Row label="Tax" value={formatCents(order.tax_cents)} />}
            <Row label="Total paid" value={formatCents(order.total_cents)} strong />
            {order.refunded_cents > 0 && <Row label="Refunded" value={formatCents(order.refunded_cents)} />}
          </dl>
        </section>
        <section aria-labelledby="address-heading" className="rounded-2xl border border-line p-4">
          <h2 id="address-heading" className="font-bold">
            Delivery
          </h2>
          <p className="mt-2">{order.customer_name}</p>
          <p className="text-sm">
            {order.delivery_address}, {shortCityLabel(order.delivery_city)}
          </p>
          <p className="text-sm text-muted">{phoneLabel(order.delivery_phone)}</p>
          {order.delivery_notes && <p className="mt-2 text-sm text-muted">Note: {order.delivery_notes}</p>}
          <p className="mt-3 text-sm">
            Kitchen:{" "}
            <a className="font-semibold text-brand underline" href={`tel:${order.kitchen_phone}`}>
              {phoneLabel(order.kitchen_phone)}
            </a>
          </p>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
