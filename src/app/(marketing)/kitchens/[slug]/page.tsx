import { SignedInSwitch } from "@/components/account/signed-in-switch";
import type { Metadata } from "next";
import { mealStyleLabel } from "@/lib/constants/meal-styles";
import Link from "next/link";
import { rateLabel } from "@/lib/marketplace/gst";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AllergenList, AllergenNotice } from "@/components/demo/allergens";
import { CompareToggle, CompareTray } from "@/components/demo/compare";
import { DietTags } from "@/components/demo/demo-chrome";
import { ThaliArt } from "@/components/demo/thali-art";
import { dietLabels, PermitBadge } from "@/components/kitchens/kitchen-card";
import { ButtonLink } from "@/components/ui/button";
import { allergenLabel } from "@/lib/constants/allergens";
import { shortCityLabel } from "@/lib/constants/cities";
import { labelFor } from "@/lib/constants/options";
import {
  andList,
  citiesOpeningSoon,
  clockLabel,
  weekdaysLabel,
  windowLabel,
  type KitchenPage,
} from "@/lib/marketplace/listing";
import { formatCents, ISO_WEEKDAYS, PLAN_KINDS } from "@/lib/validation/menu";
import { KitchenReviews } from "@/components/kitchens/kitchen-reviews";
import { kitchenReviewSummary, kitchenReviews, liveKitchen, openCities } from "@/server/kitchens";
import { stripeReady } from "@/server/stripe/client";

type Params = Promise<{ slug: string }>;

const load = cache(liveKitchen);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const kitchen = await load(slug);
  if (!kitchen) return { title: "Kitchen not found", robots: { index: false } };
  if (kitchen.is_test) {
    return { title: `Test kitchen: ${kitchen.business_name}`, robots: { index: false, follow: false } };
  }
  return {
    title: `${kitchen.business_name}: tiffin in ${shortCityLabel(kitchen.base_city)}`,
    description:
      kitchen.about ??
      `Tiffin plans from ${kitchen.business_name}, delivering to ${kitchen.cities.map(shortCityLabel).join(", ")}.`,
    alternates: { canonical: `/kitchens/${kitchen.slug}` },
  };
}

const dateLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

function kitchenAllergens(k: KitchenPage) {
  const contains = [...new Set(k.dishes.flatMap((d) => d.contains))];
  const mayContain = [...new Set(k.dishes.flatMap((d) => d.may_contain))].filter(
    (a) => !contains.includes(a),
  );
  return { contains, mayContain };
}

export default async function LiveKitchenPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const slug = (await params).slug;
  // Opened from the kitchen's own link or QR code (/k/<code>).
  const fromKitchen = (await searchParams).via === "kitchen";
  const [kitchen, open, reviews, reviewSummary] = await Promise.all([
    load(slug),
    openCities(),
    kitchenReviews(slug),
    kitchenReviewSummary(slug),
  ]);
  if (!kitchen) notFound();
  const soon = citiesOpeningSoon(kitchen.cities, open);
  const lowest = Math.min(...kitchen.plans.map((p) => Math.round(p.price_cents / p.meals)));
  // Ordering opens on a deployment once Stripe (sandbox) is set up there; until then it offers sign-up.
  // and only in cities where ordering has opened.
  const ordering = stripeReady() && soon.length < kitchen.cities.length;
  const dishById = new Map(kitchen.dishes.map((d) => [d.id, d]));
  const upcoming = kitchen.menu.slice(0, 7);
  const facts = [
    { label: "Delivery days", value: weekdaysLabel(kitchen.days.map((d) => d.weekday)) },
    { label: "Delivery window", value: windowLabel(kitchen.days) },
    { label: "Delivers to", value: kitchen.cities.map(shortCityLabel).join(", ") },
    {
      label: "Delivery fee",
      value: kitchen.delivery_fee_cents === 0 ? "Free" : formatCents(kitchen.delivery_fee_cents),
    },
    {
      label: "Minimum order",
      value: kitchen.min_order_cents === 0 ? "None" : formatCents(kitchen.min_order_cents),
    },
    ...(kitchen.charges_gst
      ? [{ label: "GST", value: `${rateLabel(kitchen.gst_rate_bps ?? 500)} added at checkout` }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28">
      <Link href="/kitchens" className="text-sm font-semibold text-brand hover:underline">
        ← All kitchens
      </Link>
      {kitchen.is_test && (
        <p role="note" className="mt-4 rounded-xl border border-line bg-surface p-3 text-sm">
          This is a test kitchen for trying Tiffin Picks. It isn&apos;t a real kitchen, isn&apos;t shown in
          browse, and payments use Stripe&apos;s test mode.
        </p>
      )}

      {fromKitchen && (
        <p role="note" className="mt-4 rounded-xl bg-brand-soft p-4">
          <span className="font-semibold">{kitchen.business_name} invited you to order here.</span> Pay
          securely by card, and skip or pause meals from your phone.
        </p>
      )}

      <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-2xl sm:aspect-[3/1]">
        <ThaliArt id={`hero-${kitchen.slug}`} menu={kitchen.dishes.map((d) => d.name)} />
        {kitchen.is_test ? (
          <span className="absolute top-4 left-4 rounded-full bg-surface px-3 py-1 text-sm font-semibold">
            Test kitchen
          </span>
        ) : (
          <PermitBadge className="absolute top-4 left-4" />
        )}
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-10">
          <header className="space-y-3">
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{kitchen.business_name}</h1>
            <p className="text-muted">
              Cooking in {shortCityLabel(kitchen.base_city)}, from{" "}
              <span className="font-semibold text-ink">{formatCents(lowest)}</span> per meal
            </p>
            <DietTags diets={dietLabels([...new Set(kitchen.dishes.flatMap((d) => d.diets))])} />
            {kitchen.about && <p className="max-w-2xl text-lg">{kitchen.about}</p>}
            {!kitchen.is_test && (
              <p className="max-w-2xl text-sm text-muted">
                Our team checked this kitchen&apos;s food permit on {shortDate(kitchen.permit_checked_on)}. We
                don&apos;t inspect kitchens. The kitchen cooks and delivers your food and is responsible for
                it.
              </p>
            )}
          </header>

          <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="bg-surface p-4">
                <dt className="text-sm text-muted">{f.label}</dt>
                <dd className="mt-0.5 font-semibold">{f.value}</dd>
              </div>
            ))}
          </dl>
          {soon.length > 0 && (
            <p className="-mt-6 text-sm">
              <span className="font-semibold">
                Ordering opens soon in {andList(soon.map(shortCityLabel))}.
              </span>{" "}
              <span className="text-muted">We&apos;re opening ordering one city at a time.</span>
            </p>
          )}
          {new Set(kitchen.days.map((d) => `${d.start}-${d.end}`)).size > 1 && (
            <ul className="-mt-6 text-sm text-muted">
              {kitchen.days.map((d) => (
                <li key={d.weekday}>
                  {ISO_WEEKDAYS[d.weekday - 1].label}: {clockLabel(d.start)}–{clockLabel(d.end)}
                </li>
              ))}
            </ul>
          )}

          <section aria-labelledby="plans-heading" id="plans" className="scroll-mt-24">
            <h2 id="plans-heading" className="text-xl font-bold">
              Plans and prices
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {kitchen.plans.map((p) => (
                <li key={p.id} className="rounded-2xl border border-line p-4">
                  <p className="text-sm font-semibold text-muted">
                    {labelFor(PLAN_KINDS, p.kind)} · {p.meals} {p.meals === 1 ? "meal" : "meals"}
                  </p>
                  <h3 className="mt-1 font-semibold">{p.name}</h3>
                  <p className="mt-1 text-2xl font-bold">{formatCents(p.price_cents)}</p>
                  <p className="text-sm text-muted">
                    {formatCents(Math.round(p.price_cents / p.meals))} per meal
                  </p>
                  <p className="mt-2 text-sm">{p.what_is_in_a_meal}</p>
                  {(p.styles.length > 0 || p.protein_grams) && (
                    <p className="mt-2 text-sm text-muted">
                      {p.styles.map(mealStyleLabel).join(", ")}
                      {p.styles.length > 0 && p.protein_grams ? ". " : ""}
                      {p.protein_grams
                        ? `About ${p.protein_grams} g protein a meal (the kitchen's estimate)`
                        : ""}
                    </p>
                  )}
                  {ordering && (
                    <ButtonLink
                      href={`/kitchens/${kitchen.slug}/order?plan=${p.id}`}
                      className="mt-3 w-full"
                      aria-label={`Order ${p.name}`}
                    >
                      Order
                    </ButtonLink>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              Plus{" "}
              {kitchen.delivery_fee_cents === 0
                ? "free delivery"
                : `${formatCents(kitchen.delivery_fee_cents)} delivery`}
              . You&apos;ll see every fee before you pay.
            </p>
          </section>

          <section aria-labelledby="menu-heading">
            <h2 id="menu-heading" className="text-xl font-bold">
              Coming up
            </h2>
            {upcoming.length === 0 ? (
              <p className="mt-3 text-muted">
                The kitchen hasn&apos;t posted its menu for the coming days yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
                {upcoming.map((day) => (
                  <li key={day.date} className="px-4 py-3">
                    <p className="font-semibold">{dateLabel(day.date)}</p>
                    <p className="text-muted">
                      {day.dishes
                        .map((id) => dishById.get(id)?.name)
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {kitchen.closed.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                Closed{" "}
                {kitchen.closed
                  .map((c) => `${dateLabel(c.date)}${c.reason ? ` (${c.reason})` : ""}`)
                  .join(", ")}
                .
              </p>
            )}
          </section>

          <section aria-labelledby="dishes-heading">
            <h2 id="dishes-heading" className="text-xl font-bold">
              Dishes and allergens
            </h2>
            <div className="mt-4 rounded-2xl border border-line p-4">
              <AllergenList allergens={kitchenAllergens(kitchen)} />
              <AllergenNotice className="mt-3 border-t border-line pt-3" />
            </div>
            <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
              {kitchen.dishes.map((d) => (
                <li key={d.id} className="px-4 py-3">
                  <p className="font-semibold">{d.name}</p>
                  {d.description && <p className="text-sm text-muted">{d.description}</p>}
                  <p className="mt-1 text-sm">
                    {dietLabels(d.diets).join(", ")}
                    {d.contains.length > 0 &&
                      ` · Contains ${d.contains.map(allergenLabel).join(", ").toLowerCase()}`}
                    {d.may_contain.length > 0 &&
                      ` · May contain ${d.may_contain.map(allergenLabel).join(", ").toLowerCase()}`}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <KitchenReviews reviews={reviews} summary={reviewSummary} />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line p-5 shadow-sm">
            {ordering ? (
              <>
                <h2 className="text-lg font-bold">Order from {kitchen.business_name}</h2>
                <p className="mt-1 text-sm text-muted">
                  Pick a plan, pay securely, and the kitchen confirms your order. If it can&apos;t, you get a
                  full refund.
                </p>
                <ButtonLink href="#plans" className="mt-4 w-full">
                  Choose a plan
                </ButtonLink>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold">Online ordering opens soon</h2>
                {/* Says nothing about an email: we don't send one when ordering opens. */}
                <SignedInSwitch
                  signedOut={
                    <>
                      <p className="mt-1 text-sm text-muted">
                        Sign up now so you&apos;re ready to order from {kitchen.business_name} once it opens.
                      </p>
                      <ButtonLink href="/signup" className="mt-4 w-full">
                        Sign up
                      </ButtonLink>
                    </>
                  }
                  signedIn={
                    <p className="mt-1 text-sm text-muted">
                      You&apos;re signed up, so you can order from {kitchen.business_name} here once it opens.
                    </p>
                  }
                />
              </>
            )}
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-sm text-muted">Weigh it up against others</span>
              <CompareToggle scope="live" slug={kitchen.slug} name={kitchen.business_name} />
            </div>
          </div>
        </aside>
      </div>
      <CompareTray scope="live" names={{ [kitchen.slug]: kitchen.business_name }} />
    </div>
  );
}
