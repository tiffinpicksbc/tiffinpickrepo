import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AllergenList, AllergenNotice } from "@/components/demo/allergens";
import { DemoNotice, DietTags } from "@/components/demo/demo-chrome";
import { samplePhotos } from "@/lib/demo/photos";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import {
  compareHref,
  compareSelection,
  DEMO_KITCHENS,
  formatCad,
  lowestPerMealCents,
  perMealCents,
  type DemoKitchen,
} from "@/lib/demo/kitchens";

export const metadata: Metadata = {
  title: "Demo: compare tiffin kitchens",
  description: "A preview of comparing tiffin kitchens side by side on Tiffin Picks, using sample kitchens.",
  alternates: { canonical: "/demo/compare" },
  robots: { index: false, follow: true },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type Row = { label: string; cell: (k: DemoKitchen) => ReactNode; lowest?: (k: DemoKitchen) => number };

const rows: Row[] = [
  { label: "Trial meal", cell: (k) => formatCad(k.trialPriceCents), lowest: (k) => k.trialPriceCents },
  {
    label: "Lowest price per meal",
    cell: (k) => formatCad(lowestPerMealCents(k)),
    lowest: lowestPerMealCents,
  },
  {
    label: "Plans",
    cell: (k) => (
      <ul className="space-y-1">
        {k.plans.map((p) => (
          <li key={p.name}>
            {p.name}: <span className="font-semibold">{formatCad(p.priceCents)}</span>{" "}
            <span className="text-muted">({formatCad(perMealCents(p))}/meal)</span>
          </li>
        ))}
      </ul>
    ),
  },
  { label: "Diets", cell: (k) => <DietTags diets={k.diets.map((d) => labelFor(DIETS, d))} /> },
  { label: "Allergens", cell: (k) => <AllergenList allergens={k.allergens} /> },
  { label: "Delivery days", cell: (k) => k.days },
  { label: "Order by", cell: (k) => k.orderBy },
  { label: "Delivers to", cell: (k) => k.deliversTo.map(shortCityLabel).join(", ") },
  { label: "A typical tiffin", cell: (k) => k.sampleMenu.join(", ") },
];

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  const picked = compareSelection((await searchParams).k);
  const slugs = picked.map((k) => k.slug);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16">
      <Link href="/demo" className="text-sm font-semibold text-brand hover:underline">
        ← All sample kitchens
      </Link>
      <DemoNotice className="mt-4" />
      <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Compare kitchens</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Prices, plans, diets and delivery side by side, so you can choose before you pay.
      </p>

      {picked.length >= 2 ? (
        <div
          role="region"
          aria-label="Comparison"
          tabIndex={0}
          className="mt-8 overflow-x-auto rounded-2xl border border-line"
        >
          <table className="w-full min-w-[600px] table-fixed border-collapse text-left text-sm">
            <caption className="sr-only">Sample kitchens compared side by side</caption>
            <thead>
              <tr>
                <td className="sticky left-0 w-28 bg-surface p-4 sm:w-40" />
                {picked.map((k) => (
                  <th key={k.slug} scope="col" className="p-4 align-top font-normal">
                    <div className="aspect-[16/10] overflow-hidden rounded-xl">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local sample pictures */}
                      <img
                        src={samplePhotos(k)[0].src}
                        alt=""
                        loading="lazy"
                        width={640}
                        height={640}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <Link
                      href={`/demo/kitchens/${k.slug}`}
                      className="mt-3 block text-base font-semibold hover:underline"
                    >
                      {k.name}
                    </Link>
                    <span className="block text-muted">
                      {k.cuisine} · {shortCityLabel(k.city)}
                    </span>
                    <Link
                      href={compareHref(slugs.filter((s) => s !== k.slug))}
                      className="mt-1 inline-block text-sm text-muted underline underline-offset-2 hover:text-ink"
                      aria-label={`Remove ${k.name} from the comparison`}
                    >
                      Remove
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const best = row.lowest ? Math.min(...picked.map(row.lowest)) : undefined;
                return (
                  <tr key={row.label} className="border-t border-line">
                    <th scope="row" className="sticky left-0 bg-surface p-4 align-top font-semibold">
                      {row.label}
                    </th>
                    {picked.map((k) => {
                      const isBest = row.lowest && row.lowest(k) === best;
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
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-8 rounded-2xl bg-cream p-5">
          {picked.length === 1
            ? `Pick at least one more kitchen to compare with ${picked[0].name}.`
            : "Pick two or three kitchens below to compare them."}
        </p>
      )}

      {picked.length >= 2 && <AllergenNotice className="mt-3" />}

      <form action="/demo/compare" className="mt-10">
        <fieldset>
          <legend className="text-lg font-bold">
            {picked.length >= 2 ? "Change the kitchens you are comparing" : "Choose kitchens to compare"}
          </legend>
          <p className="mt-1 text-sm text-muted">Pick two or three.</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_KITCHENS.map((k) => (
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
                    <span className="block font-semibold">{k.name}</span>
                    <span className="block text-sm text-muted">
                      {shortCityLabel(k.city)} · from {formatCad(lowestPerMealCents(k))}/meal
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="submit">Compare selected</Button>
          <ButtonLink href="/demo" variant="secondary">
            Browse kitchens
          </ButtonLink>
        </div>
      </form>
    </div>
  );
}
