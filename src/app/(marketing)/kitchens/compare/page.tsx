import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AllergenList, AllergenNotice } from "@/components/demo/allergens";
import { DietTags } from "@/components/demo/demo-chrome";
import { ThaliArt } from "@/components/demo/thali-art";
import { dietLabels } from "@/components/kitchens/kitchen-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import {
  kitchenHref,
  liveCompareHref,
  pickForCompare,
  weekdaysLabel,
  type LiveKitchen,
} from "@/lib/marketplace/listing";
import { formatCents } from "@/lib/validation/menu";
import { liveKitchens } from "@/server/kitchens";

export const metadata: Metadata = {
  title: "Compare tiffin kitchens",
  description: "Compare tiffin kitchens side by side: prices per meal, trial, diets, allergens and delivery.",
  alternates: { canonical: "/kitchens/compare" },
  // Every combination is its own URL; the kitchen pages are what should be found.
  robots: { index: false, follow: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Row = { label: string; cell: (k: LiveKitchen) => ReactNode; lowest?: (k: LiveKitchen) => number | null };

const rows: Row[] = [
  {
    label: "Trial meal",
    cell: (k) => (k.trial_price_cents === null ? "No trial" : formatCents(k.trial_price_cents)),
    lowest: (k) => k.trial_price_cents,
  },
  {
    label: "Lowest price per meal",
    cell: (k) => formatCents(k.lowest_per_meal_cents),
    lowest: (k) => k.lowest_per_meal_cents,
  },
  {
    label: "Delivery fee",
    cell: (k) => (k.delivery_fee_cents === 0 ? "Free" : formatCents(k.delivery_fee_cents)),
    lowest: (k) => k.delivery_fee_cents,
  },
  {
    label: "Minimum order",
    cell: (k) => (k.min_order_cents === 0 ? "None" : formatCents(k.min_order_cents)),
  },
  { label: "Diets", cell: (k) => <DietTags diets={dietLabels(k.diets)} /> },
  {
    label: "Allergens",
    cell: (k) => (
      <AllergenList allergens={{ contains: k.allergens_contains, mayContain: k.allergens_may_contain }} />
    ),
  },
  { label: "Delivery days", cell: (k) => weekdaysLabel(k.weekdays) },
  { label: "Delivers to", cell: (k) => k.cities.map(shortCityLabel).join(", ") },
  { label: "Dishes", cell: (k) => k.dish_names.join(", ") },
  { label: "Permit", cell: () => "Checked by our team" },
];

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16">
      <Link href="/kitchens" className="text-sm font-semibold text-brand hover:underline">
        ← All kitchens
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Compare kitchens</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Prices, diets, allergens and delivery side by side, so you can choose before you pay.
      </p>
      <Comparison searchParams={searchParams} />
    </div>
  );
}

async function Comparison({ searchParams }: { searchParams: SearchParams }) {
  const [params, all] = await Promise.all([searchParams, liveKitchens()]);
  const picked = pickForCompare(all, params.k);
  const slugs = picked.map((k) => k.slug);

  return (
    <>
      {picked.length >= 2 ? (
        <div
          role="region"
          aria-label="Comparison"
          tabIndex={0}
          className="mt-8 overflow-x-auto rounded-2xl border border-line"
        >
          <table className="w-full min-w-[600px] table-fixed border-collapse text-left text-sm">
            <caption className="sr-only">Kitchens compared side by side</caption>
            <thead>
              <tr>
                <td className="sticky left-0 w-28 bg-surface p-4 sm:w-40" />
                {picked.map((k) => (
                  <th key={k.slug} scope="col" className="p-4 align-top font-normal">
                    <div className="aspect-[16/10] overflow-hidden rounded-xl">
                      <ThaliArt id={`cmp-${k.slug}`} menu={k.dish_names} />
                    </div>
                    <Link
                      href={kitchenHref(k.slug)}
                      className="mt-3 block text-base font-semibold hover:underline"
                    >
                      {k.business_name}
                    </Link>
                    <span className="block text-muted">{shortCityLabel(k.base_city)}</span>
                    <Link
                      href={liveCompareHref(slugs.filter((s) => s !== k.slug))}
                      className="mt-1 inline-block text-sm text-muted underline underline-offset-2 hover:text-ink"
                      aria-label={`Remove ${k.business_name} from the comparison`}
                    >
                      Remove
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const values = row.lowest
                  ? picked.map(row.lowest).filter((v): v is number => v !== null)
                  : [];
                const best = values.length > 1 ? Math.min(...values) : undefined;
                return (
                  <tr key={row.label} className="border-t border-line">
                    <th scope="row" className="sticky left-0 bg-surface p-4 align-top font-semibold">
                      {row.label}
                    </th>
                    {picked.map((k) => {
                      const isBest = best !== undefined && row.lowest?.(k) === best;
                      return (
                        <td key={k.slug} className={cn("p-4 align-top", isBest && "bg-brand-soft")}>
                          <span className={cn(row.lowest && "text-base font-semibold")}>{row.cell(k)}</span>
                          {isBest && (
                            <span className="ml-2 rounded-md bg-brand px-1.5 py-0.5 text-xs font-semibold text-white">
                              Lowest
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr className="border-t border-line">
                <th scope="row" className="sticky left-0 bg-surface p-4 align-top font-semibold">
                  <span className="sr-only">Order</span>
                </th>
                {picked.map((k) => (
                  <td key={k.slug} className="p-4 align-top">
                    <ButtonLink
                      href={`${kitchenHref(k.slug)}#plans`}
                      aria-label={`Order from ${k.business_name}`}
                    >
                      Order
                    </ButtonLink>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-8 rounded-2xl bg-cream p-5">
          {all.length < 2
            ? "Comparing opens once two or more kitchens are live."
            : picked.length === 1
              ? `Pick at least one more kitchen to compare with ${picked[0].business_name}.`
              : "Pick two or three kitchens below to compare them."}
        </p>
      )}

      {picked.length >= 2 && <AllergenNotice className="mt-3" />}

      {all.length >= 2 && (
        <form action="/kitchens/compare" className="mt-10">
          <fieldset>
            <legend className="text-lg font-bold">
              {picked.length >= 2 ? "Change the kitchens you are comparing" : "Choose kitchens to compare"}
            </legend>
            <p className="mt-1 text-sm text-muted">Pick two or three.</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {all.map((k) => (
                <li key={k.slug}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 has-checked:border-brand has-checked:bg-brand-soft">
                    <input
                      type="checkbox"
                      name="k"
                      value={k.slug}
                      defaultChecked={slugs.includes(k.slug)}
                      className="size-5 accent-[#0e6b4f]"
                    />
                    <span>
                      <span className="block font-semibold">{k.business_name}</span>
                      <span className="block text-sm text-muted">
                        {shortCityLabel(k.base_city)} · from {formatCents(k.lowest_per_meal_cents)}/meal
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="submit">Compare selected</Button>
            <ButtonLink href="/kitchens" variant="secondary">
              Browse kitchens
            </ButtonLink>
          </div>
        </form>
      )}
    </>
  );
}
