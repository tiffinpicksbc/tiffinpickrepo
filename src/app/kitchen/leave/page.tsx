import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeaveForm } from "@/components/kitchen/leave-form";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/marketplace/kitchen-orders";
import { eventDateLabel } from "@/lib/validation/catering";
import { MAX_NOTICE_DAYS } from "@/lib/validation/leaving";
import { retryLeavingRefunds } from "@/server/actions/kitchen-leaving";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { createServiceClient } from "@/server/supabase/service";

export const metadata: Metadata = { title: "Leave Tiffin Picks" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LeavePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Leave searchParams={searchParams} />
    </Suspense>
  );
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

async function Leave({ searchParams }: { searchParams: SearchParams }) {
  const { done } = await searchParams;
  const { kitchen } = await requireMyKitchen();
  const db = createServiceClient();

  if (kitchen.leaving_on) {
    const { count: pending } = await db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", kitchen.id)
      .gt("exit_refund_cents", 0)
      .is("exit_refund_id", null)
      .not("stripe_payment_intent_id", "is", null);
    return (
      <KitchenSubpage
        title="Leaving Tiffin Picks"
        intro={`Your last delivery day is ${eventDateLabel(kitchen.leaving_on)}.`}
      >
        {done === "1" && (
          <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
            Done. Your customers have been emailed.
          </p>
        )}
        <Panel id="what-now-heading" title="What happens now">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Customers can no longer find or order from your kitchen, and you get no new catering requests.
            </li>
            <li>
              Deliver every meal up to your last day as usual, from{" "}
              <Link href="/kitchen/deliveries" className="font-semibold text-brand underline">
                Deliveries
              </Link>
              . Meals after it were cancelled and refunded.
            </li>
            <li>
              Answer any problem customers report. You&apos;re paid out what you&apos;ve earned on your usual
              schedule, in{" "}
              <Link href="/kitchen/earnings" className="font-semibold text-brand underline">
                Earnings and payouts
              </Link>
              .
            </li>
            <li>
              To stay after all or change your last day, email{" "}
              <a href="mailto:hello@tiffinpicks.ca" className="font-semibold text-brand underline">
                hello@tiffinpicks.ca
              </a>
              .
            </li>
          </ul>
        </Panel>
        {!!pending && (
          <Panel id="refunds-heading" title="Refunds still to go through">
            <form action={retryLeavingRefunds} className="flex flex-wrap items-center gap-3">
              <p>{pending === 1 ? "1 refund hasn't" : `${pending} refunds haven't`} gone through yet.</p>
              <Button type="submit" variant="secondary">
                Retry refunds
              </Button>
            </form>
          </Panel>
        )}
      </KitchenSubpage>
    );
  }

  const { data: open } = await db
    .from("orders")
    .select("id, deliveries(deliver_on, status)")
    .eq("vendor_id", kitchen.id)
    .in("status", ["awaiting_kitchen", "active", "paused"])
    .not("paid_at", "is", null);
  const lastScheduled = (open ?? [])
    .flatMap((o) => o.deliveries ?? [])
    .filter((d) => d.status === "scheduled")
    .map((d) => d.deliver_on)
    .sort()
    .at(-1);
  const { data: settings } = await db.from("platform_settings").select("leaving_notice_days").single();
  const notice = settings?.leaving_notice_days ?? 7;
  const now = today();
  const minDay = addDays(now, notice);
  const maxDay = addDays(now, MAX_NOTICE_DAYS);
  const suggested =
    lastScheduled && lastScheduled > minDay ? (lastScheduled > maxDay ? maxDay : lastScheduled) : minDay;
  const orders = open?.length ?? 0;

  return (
    <KitchenSubpage
      title="Leave Tiffin Picks"
      intro="If you're stopping, pick your last delivery day, at least a week from today. We'll stop showing your kitchen at once and tell your customers."
    >
      <Panel id="before-heading" title="Before you go">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            {orders === 0
              ? "You have no open orders."
              : `You have ${orders === 1 ? "1 open order" : `${orders} open orders`}${lastScheduled ? `, with meals scheduled up to ${eventDateLabel(lastScheduled)}` : ""}.`}{" "}
            Pick that day or later and every customer gets all their meals.
          </li>
          <li>
            Meals after your last day are cancelled, and each customer is refunded for them at their
            order&apos;s price per meal. Like any refund you cause, it comes off your payouts.
          </li>
          <li>Each customer with an open order is emailed. Your open catering quotes are withdrawn.</li>
          <li>
            You&apos;re still paid out what you&apos;ve earned, and you can still see your orders and earnings
            here.
          </li>
          <li>Taking a short break instead? Close dates in Delivery; meals move to the end of each plan.</li>
        </ul>
      </Panel>
      <Panel id="leave-heading" title="When you stop">
        <LeaveForm minDay={minDay} maxDay={maxDay} suggested={suggested} notice={notice} />
      </Panel>
    </KitchenSubpage>
  );
}
