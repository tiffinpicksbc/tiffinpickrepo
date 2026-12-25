import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderDecision, RetryRefund } from "@/components/kitchen/order-forms";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { shortCityLabel } from "@/lib/constants/cities";
import {
  COUNTED_DELIVERY,
  dayLoads,
  kitchenEarnsCents,
  shortDate,
  type DayLoad,
} from "@/lib/marketplace/kitchen-orders";
import { formatCents, isoWeekday } from "@/lib/validation/menu";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { SOURCE_LABELS, type CustomerSource } from "@/lib/marketplace/kitchen-link";
import { formatBps } from "@/lib/marketplace/terms";
import { claimOwnCustomer } from "@/server/actions/customer-source";
import { commissionModel } from "@/server/commission-model";
import { kitchenReceipt } from "@/lib/marketplace/receipts";
import { PrintButton } from "@/components/receipt/print-button";
import { ReceiptDocument } from "@/components/receipt/receipt-document";

export const metadata: Metadata = { title: "Orders" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

const CLAIM_NOTES: Record<string, string> = {
  sent: "Thanks. We've asked the customer to confirm. Their next orders pay your own-customer rate once they do.",
  failed: "That customer can't be marked as yours: it's too late, or you asked already.",
};

/** Who found one customer for this kitchen, and whether the kitchen can still say it knew them. */
type Who = {
  source: CustomerSource;
  since: string;
  claim_requested_at: string | null;
  claim_answered_at: string | null;
  claim_accepted: boolean | null;
};

const CAPACITY_DAYS = 14;
const OPEN = ["awaiting_kitchen", "active", "paused"];

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, kitchen } = await requireMyKitchen();
  const today = todayInVancouver();
  const { claim } = await searchParams;
  const claimNote = typeof claim === "string" ? CLAIM_NOTES[claim] : undefined;

  const [
    { data: orderRows },
    { data: deliveryRows },
    { data: termsRows },
    { data: dayRows },
    { data: waitingCount },
    { data: sourceRows },
    model,
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, code, status, cancel_ends_on, customer_id, customer_source, commission_bps, plan_name, meals, starts_on, customer_name, delivery_city, delivery_address, delivery_notes, subtotal_cents, delivery_fee_cents, tax_cents, tax_rate_bps, gst_number, total_cents, commission_cents, refunded_cents, decline_reason, decline_refund_status, paid_at, created_at",
      )
      .eq("vendor_id", kitchen.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("deliveries")
      .select("order_id, deliver_on, status")
      .eq("vendor_id", kitchen.id)
      .order("deliver_on"),
    supabase.rpc("vendor_terms", { p_vendor: kitchen.id }),
    supabase.from("vendor_delivery_days").select("weekday").eq("vendor_id", kitchen.id),
    supabase.rpc("kitchen_waitlist_count", { p_vendor: kitchen.id }),
    supabase
      .from("customer_sources")
      .select("customer_id, source, since, claim_requested_at, claim_answered_at, claim_accepted")
      .eq("vendor_id", kitchen.id),
    commissionModel(),
  ]);
  const sources = new Map<string, Who>((sourceRows ?? []).map((w) => [w.customer_id, w]));
  // From today's date (the database checks the exact time when the kitchen presses it).
  const claimUntil = Date.parse(`${today}T00:00:00Z`) - model.claimDays * 24 * 60 * 60 * 1000;
  const whoFound = (o: OrderRow) => {
    const w = o.customer_id ? sources.get(o.customer_id) : undefined;
    return {
      who: w,
      canClaim: !!w && w.source === "platform" && !w.claim_requested_at && Date.parse(w.since) > claimUntil,
    };
  };
  const orders = orderRows ?? [];
  const deliveries = deliveryRows ?? [];
  const terms = termsRows?.[0];

  const openIds = new Set(orders.filter((o) => OPEN.includes(o.status)).map((o) => o.id));
  const counted = deliveries.filter(
    (d) => openIds.has(d.order_id) && (COUNTED_DELIVERY as readonly string[]).includes(d.status),
  );
  const deliveryWeekdays = new Set((dayRows ?? []).map((d) => d.weekday));
  const loads = dayLoads({
    from: today,
    days: CAPACITY_DAYS,
    deliveries: counted,
    capacity: kitchen.daily_capacity,
    orderLimit: terms?.new_kitchen_daily_order_limit ?? null,
    newKitchenUntil: terms?.new_kitchen_until ?? null,
  }).filter((l) => l.meals > 0 || deliveryWeekdays.has(isoWeekday(l.date)));

  const progress = (orderId: string) => {
    const mine = deliveries.filter((d) => d.order_id === orderId);
    const delivered = mine.filter((d) => d.status === "delivered").length;
    const next = mine.find((d) => d.status === "scheduled" && d.deliver_on >= today);
    return { delivered, next: next?.deliver_on };
  };

  const waiting = orders.filter((o) => o.status === "awaiting_kitchen");
  const current = orders.filter((o) => o.status === "active" || o.status === "paused");
  const past = orders.filter((o) => !OPEN.includes(o.status)).slice(0, 30);

  return (
    <KitchenSubpage
      title="Orders"
      intro="Accept or decline new orders, and see how full the coming days are. Customers have already paid."
    >
      <nav aria-label="Today's work" className="flex flex-wrap gap-3 text-sm font-semibold">
        <Link href="/kitchen/prep" className="text-brand underline-offset-4 hover:underline">
          Prep sheet
        </Link>
        <Link href="/kitchen/deliveries" className="text-brand underline-offset-4 hover:underline">
          Delivery list
        </Link>
      </nav>

      {claimNote && (
        <p role="status" className="rounded-xl bg-brand-soft p-4">
          {claimNote}
        </p>
      )}

      <Panel id="new-heading" title={`New orders (${waiting.length})`}>
        {waiting.length === 0 ? (
          <p className="text-muted">No new orders. We&apos;ll email you when one comes in.</p>
        ) : (
          <ul className="divide-y divide-line">
            {waiting.map((o) => (
              <li key={o.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                <OrderSummary order={o} kitchenName={kitchen.business_name} {...whoFound(o)} />
                <OrderDecision orderId={o.id} code={o.code} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="current-heading" title={`Active orders (${current.length})`}>
        {current.length === 0 ? (
          <p className="text-muted">No active orders yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {current.map((o) => {
              const p = progress(o.id);
              return (
                <li key={o.id} className="py-5 first:pt-0 last:pb-0">
                  <OrderSummary order={o} kitchenName={kitchen.business_name} {...whoFound(o)} />
                  <p className="mt-2 text-sm">
                    {o.status === "paused" && <strong>Paused by the customer. </strong>}
                    {o.cancel_ends_on && (
                      <strong>Cancelled by the customer: last meal {shortDate(o.cancel_ends_on)}. </strong>
                    )}
                    {p.delivered} of {o.meals} delivered
                    {p.next && <>, next on {shortDate(p.next)}</>}.
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel id="capacity-heading" title="How full the coming days are">
        <Capacity loads={loads} />
        {(waitingCount ?? 0) > 0 && (
          <p className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
            {waitingCount === 1 ? "1 customer is" : `${waitingCount} customers are`} waiting for a spot
            because you were full. If you can cook more, raise your daily limit on the{" "}
            <Link href="/kitchen/delivery" className="font-semibold text-brand underline">
              delivery page
            </Link>
            ; we email them, oldest first, when a spot opens.
          </p>
        )}
      </Panel>

      <Panel id="past-heading" title="Past orders">
        {past.length === 0 ? (
          <p className="text-muted">Completed, cancelled and declined orders show here.</p>
        ) : (
          <ul className="divide-y divide-line">
            {past.map((o) => (
              <li key={o.id} className="space-y-2 py-5 first:pt-0 last:pb-0">
                <OrderSummary order={o} kitchenName={kitchen.business_name} {...whoFound(o)} />
                {o.status === "declined" && (
                  <p className="text-sm">
                    You declined: {o.decline_reason}.{" "}
                    {o.decline_refund_status === "pending"
                      ? "The refund has not gone through yet."
                      : o.decline_refund_status === "requested"
                        ? "Refunded in full."
                        : "No payment was taken."}
                  </p>
                )}
                {o.status === "declined" && o.decline_refund_status === "pending" && (
                  <RetryRefund orderId={o.id} />
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}

const STATUS_LABELS: Record<string, string> = {
  awaiting_kitchen: "New",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
};

type OrderRow = {
  id: string;
  cancel_ends_on: string | null;
  code: string;
  customer_id: string | null;
  customer_source: CustomerSource | null;
  commission_bps: number;
  status: string;
  plan_name: string | null;
  meals: number;
  starts_on: string;
  customer_name: string;
  delivery_city: string;
  delivery_address: string;
  delivery_notes: string | null;
  subtotal_cents: number;
  delivery_fee_cents: number;
  tax_cents: number;
  tax_rate_bps: number | null;
  gst_number: string | null;
  total_cents: number;
  commission_cents: number;
  refunded_cents: number;
  paid_at: string | null;
  created_at: string;
};

function OrderSummary({
  order: o,
  kitchenName,
  who,
  canClaim,
}: {
  order: OrderRow;
  kitchenName: string;
  who?: Who;
  canClaim: boolean;
}) {
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">
          {o.code} · {o.customer_name}
        </span>
        <span className="text-sm font-semibold text-muted">{STATUS_LABELS[o.status] ?? o.status}</span>
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Plan</dt>
        <dd>
          {o.plan_name ?? "Catering"} · {o.meals} {o.meals === 1 ? "meal" : "meals"}
        </dd>
        <dt className="text-muted">Starts</dt>
        <dd>{shortDate(o.starts_on)}</dd>
        <dt className="text-muted">Delivery area</dt>
        <dd>{shortCityLabel(o.delivery_city)}</dd>
        {o.delivery_notes && (
          <>
            <dt className="text-muted">Notes</dt>
            <dd className="break-words">{o.delivery_notes}</dd>
          </>
        )}
        <dt className="text-muted">Total paid</dt>
        <dd>
          {formatCents(o.total_cents)}
          {o.refunded_cents > 0 && <> ({formatCents(o.refunded_cents)} refunded)</>}
        </dd>
        <dt className="text-muted">Customer</dt>
        <dd>
          {SOURCE_LABELS[o.customer_source ?? "platform"]} · {formatBps(o.commission_bps)} commission
          {who?.claim_requested_at && !who.claim_answered_at && (
            <span className="text-muted"> · waiting for the customer to confirm they were yours</span>
          )}
          {who?.claim_accepted === true && o.customer_source !== "kitchen" && (
            <span className="text-muted"> · confirmed yours for later orders</span>
          )}
          {who?.claim_accepted === false && <span className="text-muted"> · the customer said no</span>}
        </dd>
        <dt className="text-muted">You earn</dt>
        <dd className="font-semibold">
          {formatCents(kitchenEarnsCents(o))}{" "}
          <span className="font-normal text-muted">after {formatCents(o.commission_cents)} commission</span>
        </dd>
      </dl>
      {canClaim && (
        <form action={claimOwnCustomer} className="mt-2">
          <input type="hidden" name="orderId" value={o.id} />
          <button
            type="submit"
            className="min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline"
          >
            I already knew this customer<span className="sr-only"> ({o.code})</span>
          </button>
        </form>
      )}
      <details className="group mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand underline-offset-4 hover:underline">
          Receipt<span className="sr-only"> for {o.code}</span>
        </summary>
        <ReceiptDocument receipt={kitchenReceipt(o, kitchenName)} className="mt-2" />
        <div className="mt-3">
          <PrintButton />
        </div>
      </details>
    </div>
  );
}

function Capacity({ loads }: { loads: DayLoad[] }) {
  if (loads.length === 0) {
    return (
      <p className="text-muted">
        Set your delivery days on the{" "}
        <Link href="/kitchen/delivery" className="font-semibold text-brand underline">
          delivery page
        </Link>{" "}
        to see how full each day is.
      </p>
    );
  }
  const capacity = loads[0].capacity;
  return (
    <>
      <p className="mb-3 text-sm text-muted">
        {capacity === null ? "You have no daily limit set." : `Your limit is ${capacity} meals a day.`}
        {loads.some((l) => l.orderLimit !== null) &&
          ` As a new kitchen you take up to ${loads.find((l) => l.orderLimit !== null)!.orderLimit} orders a day.`}{" "}
        Change it on the{" "}
        <Link href="/kitchen/delivery" className="font-semibold text-brand underline">
          delivery page
        </Link>
        .
      </p>
      <ul className="divide-y divide-line">
        {loads.map((l) => (
          <li
            key={l.date}
            className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 text-sm"
          >
            <span className="font-semibold">{shortDate(l.date)}</span>
            <span>
              {l.meals}
              {l.capacity !== null && ` of ${l.capacity}`}{" "}
              {l.meals === 1 && l.capacity === null ? "meal" : "meals"}
              {l.orderLimit !== null && ` · ${l.orders} of ${l.orderLimit} orders`}
              {l.full && <strong className="ml-2 text-danger">Full</strong>}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
