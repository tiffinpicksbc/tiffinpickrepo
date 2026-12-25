import { cityOptions } from "@/server/cities";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosedDateForm, DeliveryForm } from "@/components/kitchen/menu-forms";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { centsToField } from "@/lib/validation/menu";
import { removeClosedDate } from "@/server/actions/kitchen-menu";
import { setCancelNotice } from "@/server/actions/kitchen-notice";
import { createServiceClient } from "@/server/supabase/service";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Delivery" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function DeliveryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Delivery searchParams={searchParams} />
    </Suspense>
  );
}

const NOTICE_NOTES: Record<string, string> = {
  saved: "Saved. New orders use it; orders already placed keep theirs.",
  failed: "That didn't save. Please try again.",
};

const dateLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

async function Delivery({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, kitchen } = await requireMyKitchen();
  const today = todayInVancouver();
  const { notice } = await searchParams;
  const noticeNote = typeof notice === "string" ? NOTICE_NOTES[notice] : undefined;
  const [{ data: zones }, { data: days }, { data: closed }, allCities, { data: settings }] =
    await Promise.all([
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
      createServiceClient().from("platform_settings").select("default_cancel_notice_weeks").single(),
    ]);
  const noticeWeeks = kitchen.cancel_notice_weeks ?? settings?.default_cancel_notice_weeks ?? 1;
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
      <Panel id="notice-heading" title="When a customer cancels">
        <p className="mb-4 text-sm text-muted">
          You are paid every Monday for that week&apos;s meals. When a customer cancels a plan, the meals you
          were paid for still go out, and the rest are refunded. Pick how long that lasts for new orders.
        </p>
        {noticeNote && (
          <p role="status" className="mb-4 rounded-xl bg-brand-soft p-3 text-sm">
            {noticeNote}
          </p>
        )}
        <form action={setCancelNotice} className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="sr-only">Meals that still go out after a cancellation</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="weeks"
                value="1"
                defaultChecked={noticeWeeks === 1}
                className="size-4"
              />
              The rest of that week
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="weeks"
                value="2"
                defaultChecked={noticeWeeks === 2}
                className="size-4"
              />
              The rest of that week and the next week
            </label>
          </fieldset>
          <Button type="submit" variant="secondary">
            Save
          </Button>
        </form>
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
