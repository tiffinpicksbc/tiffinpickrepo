import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompareTray } from "@/components/demo/compare";
import { DemoNotice, DemoSwitcher, DietMark } from "@/components/demo/demo-chrome";
import { LocationButton } from "@/components/demo/location-button";
import { KitchenCard } from "@/components/demo/kitchen-card";
import { KitchenRow } from "@/components/demo/kitchen-row";
import { CityOptions } from "@/components/forms/form-parts";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { CITIES, shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import {
  DEMO_KITCHEN_NAMES,
  DEMO_SORTS,
  demoKitchensFor,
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

const cityValues = new Set<string>(CITIES.map((c) => c.value));
const dietChoices = DIETS.filter((d) => d.value !== "no_preference");
const pick = (value: unknown, allowed: (v: string) => boolean) =>
  typeof value === "string" && allowed(value) ? value : "";

export default function DemoPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28">
      <DemoSwitcher current="customer" />
      <DemoNotice className="mt-4" />
      <h1 className="mt-6 text-2xl font-bold tracking-tight sm:text-4xl">Find tiffin that delivers to you</h1>
      <Suspense>
        <Results searchParams={searchParams} />
      </Suspense>
      <section className="mt-16 flex flex-col items-start justify-between gap-4 rounded-2xl bg-cream p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <h2 className="text-xl font-bold">Want this in your city?</h2>
          <p className="mt-1 text-muted">Join the waitlist. We launch first where the most people sign up.</p>
        </div>
        <ButtonLink href="/#join">Join the waitlist</ButtonLink>
      </section>
      <CompareTray names={DEMO_KITCHEN_NAMES} />
    </div>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const city = pick(params.city, (v) => cityValues.has(v));
  const diet = pick(params.diet, (v) => dietChoices.some((d) => d.value === v));
  const sort = pick(params.sort, (v) => DEMO_SORTS.some((s) => s.value === v)) || "trial";
  const kitchens = sortDemoKitchens(demoKitchensFor(city || undefined, diet || undefined), sort);
  const one = kitchens.length === 1;
  const heading = [
    `${kitchens.length} sample ${one ? "kitchen" : "kitchens"}`,
    diet && `with ${labelFor(DIETS, diet)} meals`,
    city
      ? `${one ? "delivers" : "deliver"} to ${shortCityLabel(city)}`
      : "across Metro Vancouver and the Fraser Valley",
  ]
    .filter(Boolean)
    .join(" ");
  const href = (next: { diet?: string; sort?: string }) => {
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    const d = next.diet ?? diet;
    if (d) q.set("diet", d);
    const s = next.sort ?? sort;
    if (s !== "trial") q.set("sort", s);
    const query = q.toString();
    return query ? `/demo?${query}` : "/demo";
  };
  // Rows of highlights, like a food app's home screen, when nothing narrower than a city is chosen.
  const showRows = !diet && kitchens.length > 3;
  const cheapest = sortDemoKitchens(kitchens, "per_meal").slice(0, 6);
  const vegFirst = kitchens.filter((k) => k.diets.includes("jain") || !k.diets.includes("non_veg"));
  const lowestTrial = Math.min(...kitchens.map((k) => k.trialPriceCents));

  return (
    <>
      <form
        action="/demo"
        className="mt-4 grid gap-3 rounded-2xl border border-line p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_auto]"
      >
        <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:col-span-2 lg:col-span-1">
          <FilterSelect id="demo-city" label="Your city">
            <Select
              id="demo-city"
              name="city"
              defaultValue={city}
              className="border-0 bg-cream font-semibold"
            >
              <CityOptions placeholder="All cities" />
            </Select>
          </FilterSelect>
          <LocationButton selectId="demo-city" compact />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 lg:col-span-1">
          <FilterSelect id="demo-diet" label="Diet">
            <Select id="demo-diet" name="diet" defaultValue={diet} className="border-0 bg-cream">
              <option value="">Any diet</option>
              {dietChoices.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          </FilterSelect>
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
        <Button type="submit" className="self-end sm:col-span-2 lg:col-span-1">
          Show kitchens
        </Button>
      </form>

      <nav aria-label="Quick diet filters" className="scroll-row -mx-4 mt-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {[{ value: "", label: "All diets" }, ...dietChoices].map((d) => (
            <li key={d.value}>
              <Link
                href={href({ diet: d.value })}
                aria-current={diet === d.value ? "true" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap",
                  diet === d.value ? "bg-ink text-white" : "bg-cream hover:bg-line",
                )}
              >
                {d.value && <DietMark veg={d.value === "veg" || d.value === "jain"} />}
                {d.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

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
            <KitchenRow title="Pure veg and Jain" kitchens={vegFirst} moreHref={href({ diet: "veg" })} />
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
            <p className="mx-auto mt-1 max-w-md text-muted">
              That is exactly what the waitlist is for: tell us you want tiffin in your city and we will look
              for kitchens there.
            </p>
            <ButtonLink href="/#join" className="mt-4">
              Join the waitlist
            </ButtonLink>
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
