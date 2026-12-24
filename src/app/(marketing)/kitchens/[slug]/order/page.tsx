import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JoinKitchenWaitlist } from "@/components/account/kitchen-waitlist-form";
import { OrderForm } from "@/components/account/order-form";
import { Button } from "@/components/ui/button";
import { unusedCreditNote } from "@/lib/marketplace/credits";
import { formatCents } from "@/lib/validation/menu";
import { requireCustomer } from "@/server/account/auth";
import { leaveKitchenWaitlist } from "@/server/actions/kitchen-waitlist";
import { liveKitchen, openCities } from "@/server/kitchens";

export const metadata: Metadata = { title: "Order", robots: { index: false, follow: false } };

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const previewSchema = z.object({
  subtotal_cents: z.number(),
  delivery_fee_cents: z.number(),
  tax_cents: z.number().default(0),
  total_cents: z.number(),
  days: z.array(z.string()),
  can_schedule: z.boolean(),
});

/** Today's date in Vancouver plus `days`, as YYYY-MM-DD. */
const vancouverDate = (days = 0) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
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
  const { slug } = await params;
  const { plan: planParam } = await searchParams;
  const [kitchen, open] = await Promise.all([liveKitchen(slug), openCities()]);
  if (!kitchen) notFound();
  // Only cities where ordering has opened (city switches).
  const cities = kitchen.cities.filter((c) => open.includes(c));
  const plan = kitchen.plans.find((p) => p.id === planParam);
  if (!plan) notFound();
  const { supabase, user } = await requireCustomer(`/kitchens/${slug}/order?plan=${plan.id}`);

  const [{ data }, { data: creditData }, { data: myCredits }] = await Promise.all([
    supabase.rpc("checkout_preview", { p_plan: plan.id, p_starts_on: vancouverDate() }),
    // The Tiffin Picks credit this order would use (the database applies it when the order is placed).
    supabase.rpc("my_credit_for_plan", { p_plan: plan.id }),
    // ...and the customer's credits, to say why one isn't used on this plan
    supabase.rpc("my_credits"),
  ]);
  const credit = typeof creditData === "number" ? creditData : 0;
  const preview = previewSchema.safeParse(data);
  if (!preview.success) notFound();
  const p = preview.data;
  const creditNote = credit > 0 ? null : unusedCreditNote(myCredits ?? [], p.subtotal_cents);
  const path = `/kitchens/${slug}/order?plan=${plan.id}`;
  const { data: waiting } = p.can_schedule
    ? { data: null }
    : await supabase
        .from("kitchen_waitlist")
        .select("id, vendor_id")
        .eq("customer_id", user.id)
        .is("notified_at", null)
        .is("left_at", null)
        .in(
          "plan_id",
          kitchen.plans.map((k) => k.id),
        )
        .limit(1)
        .maybeSingle();
  const meals = `${plan.meals} ${plan.meals === 1 ? "meal" : "meals"}`;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8 pb-16">
      <Link href={`/kitchens/${slug}#plans`} className="text-sm font-semibold text-brand hover:underline">
        ← {kitchen.business_name}
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Your order</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="details-heading">
          <h2 id="details-heading" className="sr-only">
            Delivery details
          </h2>
          {cities.length === 0 ? (
            <p role="status" className="rounded-xl border border-line p-4">
              Ordering hasn&apos;t opened yet in the cities {kitchen.business_name} delivers to. We&apos;re
              opening one city at a time.
            </p>
          ) : p.can_schedule ? (
            <OrderForm
              planId={plan.id}
              cities={cities}
              defaults={{
                name: (user.user_metadata?.full_name as string | undefined) ?? "",
                city: cities.length === 1 ? cities[0] : "",
                startsOn: p.days[0],
              }}
              minDate={vancouverDate()}
              maxDate={vancouverDate(60)}
              totalLabel={formatCents(p.total_cents - credit)}
            />
          ) : (
            <div role="status" className="rounded-xl border border-line p-4">
              <p>{kitchen.business_name} is full for the coming weeks.</p>
              {waiting ? (
                <>
                  <p className="mt-2 text-sm text-muted">
                    You&apos;re on the waitlist. We&apos;ll email you once when a spot opens.
                  </p>
                  <form action={leaveKitchenWaitlist} className="mt-3">
                    <input type="hidden" name="vendorId" value={waiting.vendor_id} />
                    <input type="hidden" name="path" value={path} />
                    <Button type="submit" variant="secondary">
                      Leave the waitlist
                    </Button>
                  </form>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-muted">
                    Join the waitlist and we&apos;ll email you once when a spot opens. Or try another plan or
                    kitchen.
                  </p>
                  <JoinKitchenWaitlist planId={plan.id} path={path} />
                </>
              )}
            </div>
          )}
        </section>
        <aside aria-labelledby="summary-heading" className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line p-5 shadow-sm">
            <h2 id="summary-heading" className="font-bold">
              {plan.name}
            </h2>
            <p className="text-sm text-muted">
              {kitchen.business_name} · {meals}
            </p>
            <p className="mt-2 text-sm">{plan.what_is_in_a_meal}</p>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt>Food</dt>
                <dd>{formatCents(p.subtotal_cents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Delivery</dt>
                <dd>{p.delivery_fee_cents === 0 ? "Free" : formatCents(p.delivery_fee_cents)}</dd>
              </div>
              {p.tax_cents > 0 && (
                <div className="flex justify-between">
                  <dt>GST (charged by the kitchen)</dt>
                  <dd>{formatCents(p.tax_cents)}</dd>
                </div>
              )}
              {credit > 0 && (
                <div className="flex justify-between text-brand">
                  <dt>Tiffin Picks credit</dt>
                  <dd>−{formatCents(credit)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-2 font-semibold">
                <dt>Total</dt>
                <dd>{formatCents(p.total_cents - credit)}</dd>
              </div>
            </dl>
            {creditNote && <p className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">{creditNote}</p>}
            {p.can_schedule && (
              <p className="mt-4 text-sm text-muted">
                Earliest meals: {p.days.slice(0, 3).map(dayLabel).join(", ")}
                {p.days.length > 3 && "…"}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
