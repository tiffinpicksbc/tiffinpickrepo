import type { Metadata } from "next";
import { Suspense } from "react";
import { DayPicker } from "@/components/kitchen/day-picker";
import { DispatchActions } from "@/components/kitchen/dispatch-forms";
import { PrintButton } from "@/components/kitchen/print-button";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { shortCityLabel } from "@/lib/constants/cities";
import {
  clockLabel,
  directionsUrl,
  groupByCity,
  sameAddressStops,
  hhmm,
  phoneLabel,
  pickDate,
  shortDate,
  telHref,
} from "@/lib/marketplace/kitchen-orders";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Deliveries" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DeliveriesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Deliveries searchParams={searchParams} />
    </Suspense>
  );
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

const STATUS: Record<string, string> = {
  scheduled: "To deliver",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed: "Not delivered",
};

async function Deliveries({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, kitchen } = await requireMyKitchen();
  const today = todayInVancouver();
  const date = pickDate((await searchParams).date, today);

  const { data } = await supabase
    .from("deliveries")
    .select(
      "id, status, window_start, window_end, courier_name, eta_from, eta_to, failure_reason, delivered_at, delivered_photo_path, orders!inner(code, status, customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, plan_name)",
    )
    .eq("vendor_id", kitchen.id)
    .eq("deliver_on", date)
    .in("status", ["scheduled", "out_for_delivery", "delivered", "failed"])
    .in("orders.status", ["active", "completed"])
    // A stable order: by window, then when the meal was booked, so stops never shuffle between page loads.
    .order("window_start")
    .order("created_at")
    .order("id");
  const rows = (data ?? []).map((d) => ({
    ...d,
    city: d.orders.delivery_city,
    address: d.orders.delivery_address,
  }));

  // Drop-off photos are private; the owner sees them through five-minute links.
  const photos = new Map<string, string>();
  for (const d of rows) {
    if (!d.delivered_photo_path) continue;
    const { data: link } = await supabase.storage
      .from("delivery-photos")
      .createSignedUrl(d.delivered_photo_path, 300);
    if (link) photos.set(d.id, link.signedUrl);
  }

  const groups = groupByCity(rows);
  const open = rows.filter((d) => d.status === "scheduled" || d.status === "out_for_delivery").length;
  const stops = groups.reduce((n, g) => n + new Set(sameAddressStops(g.rows).map((s) => s.stop)).size, 0);

  return (
    <KitchenSubpage
      title={`Deliveries: ${shortDate(date)}`}
      intro="Your drop-offs for the day, grouped by area, with meals for the same address together. Mark each one as it goes out and arrives."
    >
      <DayPicker path="/kitchen/deliveries" date={date} />
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <PrintButton label="Print the delivery list" />
        <p className="text-sm text-muted">
          {rows.length === 0
            ? "No deliveries on this day."
            : `${rows.length} ${rows.length === 1 ? "meal" : "meals"} at ${stops} ${stops === 1 ? "stop" : "stops"}, ${open} still to deliver.`}
        </p>
      </div>
      {date > today && rows.length > 0 && (
        <p className="rounded-xl bg-brand-soft p-4 text-sm print:hidden">
          You can mark meals out for delivery on the day.
        </p>
      )}

      {groups.map((group) => (
        <Panel
          key={group.city}
          id={`city-${group.city}`}
          title={`${shortCityLabel(group.city)} (${group.rows.length})`}
        >
          <ul className="divide-y divide-line">
            {sameAddressStops(group.rows).map(({ row: d, ofStop, inStop }) => {
              const o = d.orders;
              const canAct =
                date <= today &&
                o.status === "active" &&
                (d.status === "scheduled" || d.status === "out_for_delivery");
              return (
                <li key={d.id} className="break-inside-avoid space-y-3 py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-semibold">
                      {o.customer_name} <span className="font-normal text-muted">· {o.code}</span>
                    </h3>
                    <span className="text-sm font-semibold">{STATUS[d.status]}</span>
                  </div>
                  <p className="break-words">{o.delivery_address}</p>
                  {inStop > 1 && (
                    <p className="text-sm font-semibold text-brand">
                      Same address: meal {ofStop} of {inStop} for this stop
                    </p>
                  )}
                  {o.delivery_notes && <p className="text-sm break-words">Notes: {o.delivery_notes}</p>}
                  <p className="text-sm text-muted">
                    {o.plan_name ?? "Catering"} · window {clockLabel(d.window_start)} to{" "}
                    {clockLabel(d.window_end)}
                  </p>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                    {o.delivery_phone && (
                      <a
                        href={telHref(o.delivery_phone)}
                        className="inline-flex min-h-11 items-center text-brand underline"
                      >
                        Call {phoneLabel(o.delivery_phone)}
                      </a>
                    )}
                    <a
                      href={directionsUrl(o.delivery_address, o.delivery_city)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-brand underline print:hidden"
                    >
                      Directions<span className="sr-only"> to {o.customer_name} (opens Google Maps)</span>
                    </a>
                  </div>
                  {d.status === "out_for_delivery" && d.eta_from && d.eta_to && (
                    <p className="text-sm">
                      {d.courier_name} is on the way, arriving {timeOf(d.eta_from)} to {timeOf(d.eta_to)}.
                    </p>
                  )}
                  {d.status === "delivered" && (
                    <p className="text-sm">
                      Delivered{d.delivered_at && ` at ${timeOf(d.delivered_at)}`}
                      {d.courier_name && ` by ${d.courier_name}`}.{" "}
                      {photos.get(d.id) && (
                        <a
                          href={photos.get(d.id)}
                          target="_blank"
                          rel="noopener"
                          className="font-semibold underline"
                        >
                          View photo<span className="sr-only"> for {o.customer_name}</span>
                        </a>
                      )}
                    </p>
                  )}
                  {d.status === "failed" && <p className="text-sm">Not delivered: {d.failure_reason}</p>}
                  {canAct && (
                    <DispatchActions
                      deliveryId={d.id}
                      who={o.customer_name}
                      status={d.status as "scheduled" | "out_for_delivery"}
                      windowStart={hhmm(d.window_start)}
                      windowEnd={hhmm(d.window_end)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      ))}
    </KitchenSubpage>
  );
}
