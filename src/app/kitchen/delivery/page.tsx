import { cityOptions } from "@/server/cities";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosedDateForm, DeliveryForm } from "@/components/kitchen/menu-forms";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { centsToField } from "@/lib/validation/menu";
import { removeClosedDate } from "@/server/actions/kitchen-menu";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Delivery" };

export default function DeliveryPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Delivery />
    </Suspense>
  );
}

const dateLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

async function Delivery() {
  const { supabase, kitchen } = await requireMyKitchen();
  const today = todayInVancouver();
  const [{ data: zones }, { data: days }, { data: closed }, allCities] = await Promise.all([
    supabase.from("vendor_zones").select("city").eq("vendor_id", kitchen.id),
    supabase
      .from("vendor_delivery_days")
      .select("weekday, window_start, window_end")
      .eq("vendor_id", kitchen.id),
    supabase
      .from("vendor_closed_dates")
      .select("closed_on, reason")
      .eq("vendor_id", kitchen.id)
      .gte("closed_on", today)
      .order("closed_on"),
    cityOptions(),
  ]);
  const cities = (zones ?? []).map((z) => z.city);

  return (
    <KitchenSubpage
      title="Delivery"
      intro="You deliver your own orders. Tell customers where and when, what you charge, and how many meals you can make in a day."
    >
      <Panel id="settings-heading" title="Where and when you deliver">
        <DeliveryForm
          cities={allCities}
          current={{
            cities: cities.length > 0 ? cities : [kitchen.base_city],
            fee: centsToField(kitchen.delivery_fee_cents),
            minimum: centsToField(kitchen.min_order_cents),
            capacity: kitchen.daily_capacity ? String(kitchen.daily_capacity) : "",
            days: Object.fromEntries(
              (days ?? []).map((d) => [
                d.weekday,
                { start: d.window_start.slice(0, 5), end: d.window_end.slice(0, 5) },
              ]),
            ),
          }}
        />
      </Panel>
      <Panel id="closed-heading" title="Days you are closed">
        <p className="mb-4 text-muted">
          Holidays or days off. No one can book these dates. Meals already booked on a date you close move to
          the end of each customer&apos;s plan, and we email those customers.
        </p>
        {(closed ?? []).length > 0 && (
          <ul className="mb-6 divide-y divide-line">
            {(closed ?? []).map((c) => (
              <li key={c.closed_on} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-semibold">{dateLabel(c.closed_on)}</span>
                  {c.reason && <span className="text-muted"> · {c.reason}</span>}
                </span>
                <form action={removeClosedDate}>
                  <input type="hidden" name="date" value={c.closed_on} />
                  <Button type="submit" variant="secondary">
                    Remove {dateLabel(c.closed_on)}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <ClosedDateForm today={today} />
      </Panel>
    </KitchenSubpage>
  );
}
