import { SignedInSwitch } from "@/components/account/signed-in-switch";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompareTray } from "@/components/demo/compare";
import { DemoNotice, DemoSwitcher } from "@/components/demo/demo-chrome";
import { FilterChips } from "@/components/demo/filter-chips";
import { LocationButton } from "@/components/demo/location-button";
import { KitchenCard } from "@/components/demo/kitchen-card";
import { KitchenRow } from "@/components/demo/kitchen-row";
import { CityOptions } from "@/components/forms/form-parts";
import { PriceRange } from "@/components/kitchens/price-range";
import { dollars, priceBounds, priceParam } from "@/lib/marketplace/listing";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ALLERGENS, allergenLabel } from "@/lib/constants/allergens";
import { BUILT_IN_CITIES, shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import {
  DEMO_KITCHEN_NAMES,
  DEMO_KITCHENS,
  listsAllergen,
  DEMO_SORTS,
  demoKitchensFor,
  lowestPerMealCents,
  formatCad,
  sortDemoKitchens,
} from "@/lib/demo/kitchens";

export const metadata: Metadata = {
  title: "Demo: browse tiffin kitchens",
  description:
    "A preview of how customers will compare tiffin kitchens on Tiffin Picks, using sample kitchens.",
  alternates: { canonical: "/demo" },
  // Sample kitchens must never show up in search results as if they were real.
  robots: { index: false, follow: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const cityValues = new Set<string>(BUILT_IN_CITIES.map((c) => c.value));
const dietChoices = DIETS.filter((d) => d.value !== "no_preference");
// Only allergens some sample kitchen lists, so every chip changes the results.
const avoidChoices = ALLERGENS.filter((a) => DEMO_KITCHENS.some((k) => listsAllergen(k, a.value))).map(
  (a) => ({ value: a.value, label: a.label.replace(" (gluten)", "") }),
);
const pick = (value: unknown, allowed: (v: string) => boolean) =>
  typeof value === "string" && allowed(value) ? value : "";

export default function DemoPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28">
      <DemoSwitcher current="customer" />
      <DemoNotice className="mt-4" />
      <h1 className="mt-6 font-display text-4xl leading-tight sm:text-5xl">
        Find tiffin that delivers to you
      </h1>
      <Suspense>
        <Results searchParams={searchParams} />
      </Suspense>
      <section className="mt-16 flex flex-col items-start justify-between gap-4 rounded-2xl bg-cream p-6 sm:flex-row sm:items-center sm:p-8">
        <SignedInSwitch
          signedOut={
            <>
              <div>
                <h2 className="text-xl font-bold">Want this in your city?</h2>
                <p className="mt-1 text-muted">
                  Sign up and tell us your city. We bring kitchens where the most people sign up.
                </p>
              </div>
              <ButtonLink href="/signup">Sign up</ButtonLink>
            </>
          }
          signedIn={
            <>
              <div>
                <h2 className="text-xl font-bold">You&apos;re signed up</h2>
                <p className="mt-1 text-muted">
                  We bring kitchens where the most people sign up, so inviting friends brings them sooner.
                </p>
              </div>
              <ButtonLink href="/account">Invite a friend</ButtonLink>
            </>
          }
        />
      </section>
      <CompareTray names={DEMO_KITCHEN_NAMES} />
    </div>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const city = pick(params.city, (v) => cityValues.has(v));
  const diets = dietChoices.map((d) => d.value).filter((v) => [params.diet].flat().includes(v));
  const sort = pick(params.sort, (v) => DEMO_SORTS.some((s) => s.value === v)) || "trial";
  const avoid = avoidChoices.map((a) => a.value).filter((v) => [params.avoid].flat().includes(v));
  const matching = demoKitchensFor(city || undefined, diets, avoid);
  // The price range, as on /kitchens: from the cheapest to the dearest meal of the sample kitchens.
  const bounds = priceBounds(DEMO_KITCHENS.map((k) => ({ lowest_per_meal_cents: lowestPerMealCents(k) })));
  const minCents = priceParam(
    pick(params.min, () => true),
    bounds,
    "min",
  );
  const maxCents = priceParam(
    pick(params.max, () => true),
    bounds,
    "max",
  );
  const kitchens = sortDemoKitchens(
    matching.filter((k) => {
      const price = lowestPerMealCents(k);
      return (!minCents || price >= minCents) && (!maxCents || price <= maxCents);
    }),
    sort,
  );
  const filterKey = [city, sort, minCents, maxCents, ...diets, "/", ...avoid].join("|");
  const one = kitchens.length === 1;
  const heading = [
    `${kitchens.length} sample ${one ? "kitchen" : "kitchens"}`,
    diets.length > 0 && `with ${andList(diets.map((d) => labelFor(DIETS, d)))} meals`,
    city
      ? `${one ? "delivers" : "deliver"} to ${shortCityLabel(city)}`
      : "across Metro Vancouver and the Fraser Valley",
    avoid.length > 0 && `without ${andList(avoid.map((a) => allergenLabel(a).toLowerCase()))}`,
    minCents && maxCents
      ? `from ${dollars(minCents)} to ${dollars(maxCents)} a meal`
      : maxCents
        ? `up to ${dollars(maxCents)} a meal`
        : minCents && `from ${dollars(minCents)} a meal`,
  ]
    .filter(Boolean)
    .join(" ");
  const href = (next: { diets?: readonly string[]; avoid?: readonly string[]; sort?: string }) => {
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    for (const d of next.diets ?? diets) q.append("diet", d);
    for (const a of next.avoid ?? avoid) q.append("avoid", a);
    if (minCents) q.set("min", String(minCents));
    if (maxCents) q.set("max", String(maxCents));
    const s = next.sort ?? sort;
    if (s !== "trial") q.set("sort", s);
    const query = q.toString();
    return query ? `/demo?${query}` : "/demo";
  };
  // Rows of highlights, like a food app's home screen, when nothing narrower than a city is chosen.
  const showRows = diets.length === 0 && avoid.length === 0 && !minCents && !maxCents && kitchens.length > 3;
  const cheapest = sortDemoKitchens(kitchens, "per_meal").slice(0, 6);
  const vegFirst = kitchens.filter((k) => k.diets.includes("jain") || !k.diets.includes("non_veg"));
  const lowestTrial = Math.min(...kitchens.map((k) => k.trialPriceCents));

  return (
    <>
      {/* Keyed on the filters so the fields show the new choice after each in-app navigation. */}
      <form
        key={filterKey}
        id="demo-filters"
        action="/demo"
        className="mt-4 grid grid-cols-[1fr_auto] gap-3 rounded-2xl border border-line p-3 shadow-sm lg:grid-cols-[1.4fr_1fr_1fr_auto]"
      >
        <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-2 lg:col-span-1">
          <FilterSelect id="demo-city" label="Your city">
            <Select
              id="demo-city"
              name="city"
              defaultValue={city}
              className="border-0 bg-cream font-semibold"
            >
              <CityOptions placeholder="All cities" cities={BUILT_IN_CITIES} />
            </Select>
          </FilterSelect>
          <LocationButton selectId="demo-city" compact />
        </div>
        <div className="col-span-2 lg:col-span-1">
          <PriceRange low={bounds.low} high={bounds.high} min={minCents} max={maxCents} />
        </div>
        <div>
          <FilterSelect id="demo-sort" label="Sort by">
            <Select id="demo-sort" name="sort" defaultValue={sort} className="border-0 bg-cream">
              {DEMO_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </FilterSelect>
        </div>
        <Button type="submit" className="self-end">
          Show kitchens
        </Button>
      </form>

      <FilterChips
        key={`diet-${filterKey}`}
        kind="diet"
        formId="demo-filters"
        name="diet"
        legend="Diet"
        choices={dietChoices}
        selected={diets}
        clearHref={href({ diets: [] })}
        clearLabel="Any diet"
      />
      <FilterChips
        key={`avoid-${filterKey}`}
        kind="avoid"
        formId="demo-filters"
        name="avoid"
        legend="Hide kitchens using"
        choices={avoidChoices}
        selected={avoid}
        clearHref={href({ avoid: [] })}
        clearLabel="Show all"
      />
      {avoid.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Hides kitchens whose food contains or may contain what you picked. Kitchens can&apos;t rule out
          traces, so if you have a severe allergy, ask the kitchen before you order.
        </p>
      )}

      {showRows && (
        <>
          <Link
            href={href({ sort: "trial" })}
            className="mt-6 flex items-center justify-between gap-4 overflow-hidden rounded-2xl bg-brand p-5 text-white sm:p-7"
          >
            <span>
              <span className="block text-sm font-semibold text-white/80">Not sure yet?</span>
              <span className="mt-1 block text-2xl font-bold tracking-tight sm:text-3xl">
                Try one meal from {formatCad(lowestTrial)}
              </span>
              <span className="mt-1 block text-white/85">
                Every kitchen offers a trial tiffin. No plan needed.
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-brand"
            >
              →
            </span>
          </Link>
          <KitchenRow title="Best value per meal" kitchens={cheapest} moreHref={href({ sort: "per_meal" })} />
          {vegFirst.length > 1 && (
            <KitchenRow title="Pure veg and Jain" kitchens={vegFirst} moreHref={href({ diets: ["veg"] })} />
          )}
        </>
      )}

      <section aria-labelledby="results-heading" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="results-heading" className="text-xl font-bold">
            {heading}
          </h2>
          <p className="text-sm text-muted">Tap Compare on up to 3 kitchens to see them side by side.</p>
        </div>
        {kitchens.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-line p-8 text-center">
            <p className="font-semibold">No sample kitchens here yet</p>
            <SignedInSwitch
              signedOut={
                <>
                  <p className="mx-auto mt-1 max-w-md text-muted">
                    Sign up and tell us your city, and we will look for kitchens there.
                  </p>
                  <ButtonLink href="/signup" className="mt-4">
                    Sign up
                  </ButtonLink>
                </>
              }
              signedIn={
                <ButtonLink href="/demo" variant="secondary" className="mt-4">
                  See all sample kitchens
                </ButtonLink>
              }
            />
          </div>
        ) : (
          <ul className="mt-5 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.map((k) => (
              <li key={k.slug} className="flex">
                <KitchenCard kitchen={k} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** "A", "A and B", "A, B and C". */
function andList(items: readonly string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function FilterSelect({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block px-1 text-xs font-semibold text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}
