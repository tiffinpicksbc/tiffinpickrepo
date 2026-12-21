import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoNotice, DietTags, SampleBadge } from "@/components/demo/demo-chrome";
import { ButtonLink } from "@/components/ui/button";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import { findDemoKitchen, formatCad, perMealCents } from "@/lib/demo/kitchens";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const kitchen = findDemoKitchen((await params).slug);
  return {
    title: kitchen ? `Demo: ${kitchen.name}` : "Demo kitchen",
    robots: { index: false, follow: true },
  };
}

export default async function DemoKitchenPage({ params }: { params: Params }) {
  const kitchen = findDemoKitchen((await params).slug);
  if (!kitchen) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <Link href="/demo" className="font-semibold text-saffron underline">
        ← All sample kitchens
      </Link>
      <DemoNotice />

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-extrabold tracking-tight">{kitchen.name}</h1>
          <SampleBadge />
        </div>
        <p className="text-lg text-muted">
          {kitchen.cuisine} · {shortCityLabel(kitchen.city)}
        </p>
        <DietTags diets={kitchen.diets.map((d) => labelFor(DIETS, d))} />
        <p>{kitchen.about}</p>
      </header>

      <dl className="grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted">Delivery days</dt>
          <dd className="font-semibold">{kitchen.days}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Order by</dt>
          <dd className="font-semibold">{kitchen.orderBy}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Delivers to</dt>
          <dd className="font-semibold">{kitchen.deliversTo.map(shortCityLabel).join(", ")}</dd>
        </div>
      </dl>

      <section aria-labelledby="menu-heading">
        <h2 id="menu-heading" className="text-2xl font-extrabold">
          A typical tiffin
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {kitchen.sampleMenu.map((item) => (
            <li key={item} className="rounded-full border border-line bg-surface px-3 py-1">
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="plans-heading">
        <h2 id="plans-heading" className="text-2xl font-extrabold">
          Plans and prices
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          <li className="rounded-2xl border border-line bg-surface p-4">
            <p className="font-semibold">Trial meal</p>
            <p className="mt-1 text-2xl font-extrabold">{formatCad(kitchen.trialPriceCents)}</p>
            <p className="text-sm text-muted">One tiffin, no commitment</p>
          </li>
          {kitchen.plans.map((p) => (
            <li key={p.name} className="rounded-2xl border border-line bg-surface p-4">
              <p className="font-semibold">{p.name}</p>
              <p className="mt-1 text-2xl font-extrabold">{formatCad(p.priceCents)}</p>
              <p className="text-sm text-muted">{formatCad(perMealCents(p))} per meal</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">
          At launch you will pay online when you order, and see every fee before you pay. The kitchen delivers
          to you.
        </p>
      </section>

      <section className="rounded-3xl bg-ink p-6 text-cream sm:p-8">
        <h2 className="text-2xl font-extrabold">Ordering opens at launch</h2>
        <p className="mt-2 text-cream/85">
          Join the waitlist to hear first when real kitchens open in your city.
        </p>
        <ButtonLink href="/#join" className="mt-4">
          Join the waitlist
        </ButtonLink>
      </section>
    </div>
  );
}
