import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AcceptQuoteForm } from "@/components/catering/accept-quote-form";
import { Button } from "@/components/ui/button";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS } from "@/lib/constants/options";
import {
  CATERING_REQUEST_STATUS_LABELS,
  cancelWindowLabel,
  eventDateLabel,
  QUOTE_STATUS_LABELS,
  timeLabel,
} from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { requireCustomer } from "@/server/account/auth";
import { closeCateringRequest } from "@/server/actions/catering";

export const metadata: Metadata = { title: "Your catering request", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const requestSchema = z.object({
  id: z.string(),
  code: z.string(),
  city: z.string(),
  event_on: z.string(),
  deliver_at: z.string(),
  guests: z.number(),
  diets: z.array(z.string()),
  budget_cents: z.number().nullable(),
  details: z.string().nullable(),
  status: z.string(),
  bookable: z.boolean(),
  booked_order_id: z.string().nullable(),
  quotes: z.array(
    z.object({
      id: z.string(),
      kitchen_name: z.string(),
      kitchen_slug: z.string(),
      food_cents: z.number(),
      delivery_fee_cents: z.number(),
      gst_cents: z.number(),
      gst_rate_bps: z.number().nullable(),
      total_cents: z.number(),
      menu: z.string(),
      valid_until: z.string(),
      cancel_hours: z.number(),
      status: z.string(),
      acceptable: z.boolean(),
    }),
  ),
});

const dietLabel = (v: string) => DIETS.find((d) => d.value === v)?.label ?? v;

export default async function CateringRequestPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { sent } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, user } = await requireCustomer(`/account/catering/${id}`);
  const { data } = await supabase.rpc("my_catering_request", { p_request: id });
  const parsed = requestSchema.safeParse(data);
  if (!parsed.success) notFound();
  const r = parsed.data;
  const live = r.quotes.filter((q) => q.status === "sent" || q.status === "accepted");
  const past = r.quotes.filter((q) => !live.includes(q));
  const defaultName = String(user.user_metadata?.full_name ?? "");

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16">
      <Link href="/account" className="text-sm font-semibold text-brand hover:underline">
        ← My orders
      </Link>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-4xl leading-tight">Catering for {r.guests} guests</h1>
        <span className="text-muted">Request {r.code}</span>
      </div>
      <p className="mt-1 text-lg">
        {eventDateLabel(r.event_on)}, food by {timeLabel(r.deliver_at)}, in {shortCityLabel(r.city)}
      </p>
      <p className="mt-1 font-semibold">
        {r.status === "open" && !r.bookable ? "Too late to book" : CATERING_REQUEST_STATUS_LABELS[r.status]}
      </p>
      {sent === "1" && (
        <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          Request sent. Kitchens that cater in {shortCityLabel(r.city)} can now quote, and we&apos;ll email
          you each quote.
        </p>
      )}
      <dl className="mt-4 space-y-1 text-sm text-muted">
        {r.diets.length > 0 && (
          <div>
            <dt className="inline font-semibold text-ink">Diets: </dt>
            <dd className="inline">{r.diets.map(dietLabel).join(", ")}</dd>
          </div>
        )}
        {r.budget_cents !== null && (
          <div>
            <dt className="inline font-semibold text-ink">Budget: </dt>
            <dd className="inline">about {formatCents(r.budget_cents)}</dd>
          </div>
        )}
        {r.details && (
          <div>
            <dt className="inline font-semibold text-ink">About the event: </dt>
            <dd className="inline whitespace-pre-wrap">{r.details}</dd>
          </div>
        )}
      </dl>
      {r.booked_order_id && (
        <p className="mt-4">
          <Link href={`/account/orders/${r.booked_order_id}`} className="font-semibold text-brand underline">
            See your booking
          </Link>
        </p>
      )}

      <section aria-labelledby="quotes-heading" className="mt-10">
        <h2 id="quotes-heading" className="font-display text-3xl">
          Quotes
        </h2>
        {live.length === 0 ? (
          <p className="mt-3 text-muted">
            {r.status === "open" && r.bookable
              ? "No quotes yet. We'll email you as they come in."
              : "No quotes."}
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {live.map((q) => (
              <li key={q.id} className="border-t-2 border-steel pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/kitchens/${q.kitchen_slug}`}
                    className="text-lg font-semibold hover:text-brand"
                  >
                    {q.kitchen_name}
                  </Link>
                  <span className="text-lg font-semibold">{formatCents(q.total_cents)}</span>
                </div>
                <p className="text-sm text-muted">
                  {formatCents(q.food_cents)} for the food
                  {q.delivery_fee_cents > 0
                    ? ` and ${formatCents(q.delivery_fee_cents)} delivery`
                    : ", delivery included"}
                  {q.gst_cents > 0 && q.gst_rate_bps
                    ? `, plus ${formatCents(q.gst_cents)} GST (${q.gst_rate_bps / 100}%) charged by the kitchen`
                    : ""}
                  , about {formatCents(Math.round(q.food_cents / r.guests))} a guest.{" "}
                  {q.status === "accepted"
                    ? "Accepted."
                    : `You can accept it until ${eventDateLabel(q.valid_until)}.`}
                </p>
                <p className="mt-2 whitespace-pre-wrap">{q.menu}</p>
                <p className="mt-2 text-sm">
                  Free cancellation up to {cancelWindowLabel(q.cancel_hours)} before the delivery, for a full
                  refund.
                </p>
                {q.acceptable && (
                  <AcceptQuoteForm
                    quoteId={q.id}
                    defaultName={defaultName}
                    totalLabel={formatCents(q.total_cents)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {past.length > 0 && (
          <details className="mt-6 text-sm">
            <summary className="cursor-pointer font-semibold">Other quotes ({past.length})</summary>
            <ul className="mt-2 space-y-1 text-muted">
              {past.map((q) => (
                <li key={q.id}>
                  {q.kitchen_name}: {formatCents(q.total_cents)},{" "}
                  {QUOTE_STATUS_LABELS[q.status].toLowerCase()}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {r.status === "open" && (
        <form action={closeCateringRequest} className="mt-10 border-t border-line pt-6">
          <input type="hidden" name="requestId" value={r.id} />
          <p className="mb-2 text-sm text-muted">Don&apos;t need it any more? Kitchens stop seeing it.</p>
          <Button type="submit" variant="secondary">
            Close this request
          </Button>
        </form>
      )}
    </div>
  );
}
