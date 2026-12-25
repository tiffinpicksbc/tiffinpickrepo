import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CateringQuoteForm } from "@/components/kitchen/catering-quote-form";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS } from "@/lib/constants/options";
import { addDays } from "@/lib/marketplace/kitchen-orders";
import { CANCEL_WINDOWS, eventDateLabel, QUOTE_STATUS_LABELS, timeLabel } from "@/lib/validation/catering";
import { centsToField, formatCents } from "@/lib/validation/menu";
import { setCateringCancelHours, setOffersCatering, withdrawCateringQuote } from "@/server/actions/catering";
import { createServiceClient } from "@/server/supabase/service";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Catering" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function KitchenCateringPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Catering searchParams={searchParams} />
    </Suspense>
  );
}

const dietLabel = (v: string) => DIETS.find((d) => d.value === v)?.label ?? v;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

async function Catering({ searchParams }: { searchParams: SearchParams }) {
  const { quoted: justQuoted } = await searchParams;
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase.rpc("kitchen_catering_requests");
  const { data: settings } = await createServiceClient()
    .from("platform_settings")
    .select("default_catering_cancel_hours, gst_rate_bps")
    .single();
  const cancelHours = kitchen.catering_cancel_hours ?? settings?.default_catering_cancel_hours ?? 24;
  const all = data ?? [];
  const toQuote = all.filter((r) => r.can_quote && (!r.quote_id || r.quote_status !== "sent"));
  const quoted = all.filter((r) => r.quote_id && !(r.can_quote && r.quote_status !== "sent"));

  return (
    <KitchenSubpage
      title="Catering"
      intro="Customers planning an event for 10 or more ask for quotes. If you cater and deliver to their city, you see the request here and by email, without their name or contact details. Quote a price and a menu; if they accept, they pay in full and the booking shows in your orders to confirm, like any order."
    >
      {justQuoted === "1" && (
        <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
          Quote sent. The customer has been emailed.
        </p>
      )}
      <Panel id="switch-heading" title="Catering requests">
        <form action={setOffersCatering} className="flex flex-wrap items-center justify-between gap-3">
          <input type="hidden" name="on" value={kitchen.offers_catering ? "false" : "true"} />
          <p>
            {kitchen.offers_catering
              ? "You're getting catering requests for your delivery cities."
              : "You're not getting catering requests."}
          </p>
          <Button type="submit" variant={kitchen.offers_catering ? "secondary" : "primary"}>
            {kitchen.offers_catering ? "Stop catering requests" : "Get catering requests"}
          </Button>
        </form>
        <form action={setCateringCancelHours} className="mt-5 border-t border-line pt-5">
          <label htmlFor="cancel-hours" className="block font-semibold">
            Free cancellation
          </label>
          <p id="cancel-hours-hint" className="text-sm text-muted">
            Customers can cancel a booking for a full refund until this long before the delivery; after that
            they can&apos;t cancel online. Shown on your quotes. A change applies to quotes you send from now
            on.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Select
              id="cancel-hours"
              name="hours"
              aria-describedby="cancel-hours-hint"
              defaultValue={String(cancelHours)}
              className="w-auto"
            >
              {CANCEL_WINDOWS.map((w) => (
                <option key={w.hours} value={w.hours}>
                  Up to {w.label} before
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">
              Save
            </Button>
          </div>
        </form>
      </Panel>

      <Panel id="open-heading" title={toQuote.length ? `To quote (${toQuote.length})` : "To quote"}>
        {toQuote.length === 0 ? (
          <p className="text-muted">
            {kitchen.offers_catering
              ? "No open requests in your cities right now."
              : "Switch requests on above."}
          </p>
        ) : (
          <>
            {kitchen.charges_gst && kitchen.gst_number && (
              <p className="text-sm text-muted">
                Quote your prices before GST. You charge GST, so {(settings?.gst_rate_bps ?? 500) / 100}% is
                added on the food and delivery: the customer sees it on your quote and pays it at checkout.
              </p>
            )}
            <ul className="divide-y divide-line">
              {toQuote.map((r) => (
                <li key={r.request_id} className="py-4">
                  <h3 className="font-semibold">
                    {r.guests} guests, {eventDateLabel(r.event_on)}
                  </h3>
                  <p className="text-sm text-muted">
                    Food by {timeLabel(r.deliver_at)} in {shortCityLabel(r.city)}, request {r.code}
                    {r.diets.length > 0 && `. Diets: ${r.diets.map(dietLabel).join(", ")}`}
                    {r.budget_cents !== null && `. Budget about ${formatCents(r.budget_cents)}`}
                  </p>
                  {r.details && <p className="mt-2 whitespace-pre-wrap">{r.details}</p>}
                  <CateringQuoteForm
                    requestId={r.request_id}
                    minValidUntil={today()}
                    maxValidUntil={r.event_on}
                    current={
                      r.quote_id
                        ? {
                            food: centsToField(r.food_cents ?? 0),
                            deliveryFee: centsToField(r.delivery_fee_cents ?? 0),
                            menu: r.menu ?? "",
                            validUntil: addDays(today(), 7) < r.event_on ? addDays(today(), 7) : r.event_on,
                          }
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel id="quoted-heading" title="Your quotes">
        {quoted.length === 0 ? (
          <p className="text-muted">None yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {quoted.map((r) => (
              <li key={r.request_id} className="py-4">
                <h3 className="font-semibold">
                  {r.guests} guests, {eventDateLabel(r.event_on)}
                </h3>
                <p className="text-sm text-muted">
                  {formatCents((r.food_cents ?? 0) + (r.delivery_fee_cents ?? 0))},{" "}
                  {r.request_status === "booked_by_you"
                    ? "booked with you"
                    : r.request_status === "booked"
                      ? "the customer chose another kitchen"
                      : r.request_status === "closed"
                        ? "the customer closed the request"
                        : r.request_status === "past"
                          ? "too late to book"
                          : r.quote_status === "declined"
                            ? "you declined the booking"
                            : `${QUOTE_STATUS_LABELS[r.quote_status ?? "sent"].toLowerCase()}, valid until ${eventDateLabel(r.valid_until!)}`}
                </p>
                {r.order_id && (
                  <Link
                    href="/kitchen/orders"
                    className="mt-1 inline-block text-sm font-semibold text-brand underline"
                  >
                    See it in your orders
                  </Link>
                )}
                {r.can_quote && r.quote_status === "sent" && (
                  <>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold">Change the quote</summary>
                      <CateringQuoteForm
                        requestId={r.request_id}
                        minValidUntil={today()}
                        maxValidUntil={r.event_on}
                        current={{
                          food: centsToField(r.food_cents ?? 0),
                          deliveryFee: centsToField(r.delivery_fee_cents ?? 0),
                          menu: r.menu ?? "",
                          validUntil: r.valid_until ?? r.event_on,
                        }}
                      />
                    </details>
                    <form action={withdrawCateringQuote} className="mt-2">
                      <input type="hidden" name="quoteId" value={r.quote_id!} />
                      <Button type="submit" variant="secondary">
                        Withdraw quote
                      </Button>
                    </form>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}
