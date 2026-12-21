import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoNotice, DemoSwitcher } from "@/components/demo/demo-chrome";
import { KitchenCard } from "@/components/demo/kitchen-card";
import { CityOptions } from "@/components/forms/form-parts";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { CITIES, shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import { demoKitchensFor } from "@/lib/demo/kitchens";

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

export default function DemoPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <div className="space-y-4">
        <DemoSwitcher current="customer" />
        <h1 className="text-4xl leading-tight font-extrabold tracking-tight">
          Find tiffin that delivers to you
        </h1>
        <p className="max-w-2xl text-lg text-muted">
          This is what you will see when Tiffin Picks opens. Pick your city and diet to compare kitchens by
          price, menu and delivery days.
        </p>
        <DemoNotice />
      </div>
      <Suspense>
        <Results searchParams={searchParams} />
      </Suspense>
      <section className="rounded-3xl bg-turmeric-soft p-6 sm:p-8">
        <h2 className="text-2xl font-extrabold">Want this in your city?</h2>
        <p className="mt-2 text-muted">Join the waitlist. We launch first where the most people sign up.</p>
        <ButtonLink href="/#join" className="mt-4">
          Join the waitlist
        </ButtonLink>
      </section>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const city = typeof params.city === "string" && cityValues.has(params.city) ? params.city : "";
  const diet =
    typeof params.diet === "string" && dietChoices.some((d) => d.value === params.diet) ? params.diet : "";
  const kitchens = demoKitchensFor(city || undefined, diet || undefined);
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

  return (
    <>
      <form
        action="/demo"
        className="grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <Field id="demo-city" label="Your city">
          {() => (
            <Select id="demo-city" name="city" defaultValue={city}>
              <CityOptions placeholder="All cities" />
            </Select>
          )}
        </Field>
        <Field id="demo-diet" label="Diet">
          {() => (
            <Select id="demo-diet" name="diet" defaultValue={diet}>
              <option value="">Any diet</option>
              {dietChoices.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit">Show kitchens</Button>
      </form>

      <section aria-labelledby="results-heading" className="space-y-4">
        <h2 id="results-heading" className="text-xl font-bold">
          {heading}
        </h2>
        {kitchens.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-muted">
            No sample kitchens here yet. That is exactly what the waitlist is for: tell us you want tiffin in
            your city and we will look for kitchens there.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
