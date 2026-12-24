import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AllergenList, AllergenNotice } from "@/components/demo/allergens";
import { CompareToggle, CompareTray } from "@/components/demo/compare";
import { DemoNotice, DietTags, SampleBadge } from "@/components/demo/demo-chrome";
import { samplePhotos } from "@/lib/demo/photos";
import { ButtonLink } from "@/components/ui/button";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor } from "@/lib/constants/options";
import { waitlistAccount } from "@/server/waitlist-account";
import { SignedInSwitch } from "@/components/account/signed-in-switch";
import {
  DEMO_KITCHEN_NAMES,
  findDemoKitchen,
  formatCad,
  lowestPerMealCents,
  perMealCents,
} from "@/lib/demo/kitchens";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ plan?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const kitchen = findDemoKitchen((await params).slug);
  return {
    title: kitchen ? `Demo: ${kitchen.name}` : "Demo kitchen",
    robots: { index: false, follow: true },
  };
}

export default async function DemoKitchenPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const kitchen = findDemoKitchen((await params).slug);
  if (!kitchen) notFound();
  // A sample kitchen's plans can be picked like a real one (founder, 2026-12-24: "people want to see that"), then the
  // page shows a sample order that says plainly it is a demo.
  const choices = [
    {
      key: "trial",
      name: "Trial meal",
      meals: 1,
      priceCents: kitchen.trialPriceCents,
      note: "One tiffin, no commitment",
    },
    ...kitchen.plans.map((p, i) => ({
      key: String(i),
      name: p.name,
      meals: p.meals,
      priceCents: p.priceCents,
      note: `${formatCad(perMealCents(p))} per meal`,
    })),
  ];
  const { plan: planKey } = await searchParams;
  const chosen = choices.find((c) => c.key === planKey);
  const photos = samplePhotos(kitchen);

  const facts = [
    { label: "Delivery days", value: kitchen.days },
    { label: "Order by", value: kitchen.orderBy },
    { label: "Delivers to", value: kitchen.deliversTo.map(shortCityLabel).join(", ") },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-28">
      <Link href="/demo" className="text-sm font-semibold text-brand hover:underline">
        ← All sample kitchens
      </Link>
      <DemoNotice className="mt-4" />

      <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-2xl sm:aspect-[3/1]">
        {/* eslint-disable-next-line @next/next/no-img-element -- local sample pictures */}
        <img
          src={photos[0].src}
          alt={`Sample picture: ${photos[0].alt}`}
          width={640}
          height={640}
          className="h-full w-full object-cover"
        />
        <SampleBadge className="absolute top-4 left-4" />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-10">
          <header className="space-y-3">
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{kitchen.name}</h1>
            <p className="text-muted">
              {kitchen.cuisine} from {shortCityLabel(kitchen.city)}, from{" "}
              <span className="font-semibold text-ink">{formatCad(lowestPerMealCents(kitchen))}</span> per
              meal
            </p>
            <DietTags diets={kitchen.diets.map((d) => labelFor(DIETS, d))} />
            <p className="max-w-2xl text-lg">{kitchen.about}</p>
          </header>

          <section aria-labelledby="gallery-heading">
            <h2 id="gallery-heading" className="text-xl font-bold">
              From {kitchen.name}
            </h2>
            <p className="text-sm text-muted">
              Sample pictures. Real kitchens show photos of their own food here, and can add one short video.
            </p>
            {/* scrolls sideways, so keyboard users can focus it and scroll with the arrow keys */}
            <ul
              tabIndex={0}
              aria-label={`Sample pictures from ${kitchen.name}`}
              className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 focus-visible:outline-2 focus-visible:outline-brand sm:mx-0 sm:px-0"
            >
              {photos.slice(1).map((p) => (
                <li key={p.src} className="w-64 shrink-0 snap-start sm:w-80">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local sample pictures */}
                  <img
                    src={p.src}
                    alt={`Sample picture: ${p.alt}`}
                    loading="lazy"
                    width={640}
                    height={640}
                    className="aspect-[4/3] w-full rounded-2xl object-cover"
                  />
                </li>
              ))}
            </ul>
          </section>

          <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="bg-surface p-4">
                <dt className="text-sm text-muted">{f.label}</dt>
                <dd className="mt-0.5 font-semibold">{f.value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="plans-heading">
            <h2 id="plans-heading" className="text-xl font-bold">
              Plans and prices
            </h2>
            <p className="mt-1 text-sm text-muted">Tap a plan to see what ordering it looks like.</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {choices.map((c) => (
                <li key={c.key}>
                  <Link
                    href={`/demo/kitchens/${kitchen.slug}?plan=${c.key}#sample-order`}
                    scroll={false}
                    aria-current={chosen?.key === c.key ? "true" : undefined}
                    className="press block h-full rounded-2xl border border-line p-4 transition-colors hover:border-brand aria-[current]:border-2 aria-[current]:border-brand aria-[current]:bg-brand-soft"
                  >
                    <span className="block text-sm font-semibold text-muted">{c.name}</span>
                    <span className="mt-1 block text-2xl font-bold">{formatCad(c.priceCents)}</span>
                    <span className="mt-1 block text-sm text-muted">{c.note}</span>
                    <span className="mt-3 block text-sm font-semibold text-brand">
                      {chosen?.key === c.key ? "Picked" : "Pick this plan"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {chosen && <SampleOrder kitchenName={kitchen.name} slug={kitchen.slug} choice={chosen} />}
            <p className="mt-3 text-sm text-muted">
              At launch you will pay online when you order, and see every fee before you pay. The kitchen
              delivers to you.
            </p>
          </section>

          <section aria-labelledby="allergens-heading">
            <h2 id="allergens-heading" className="text-xl font-bold">
              Allergens
            </h2>
            <div className="mt-4 rounded-2xl border border-line p-4">
              <AllergenList allergens={kitchen.allergens} />
              <AllergenNotice className="mt-3 border-t border-line pt-3" />
            </div>
            <p className="mt-2 text-sm text-muted">At launch, kitchens will list allergens for every dish.</p>
          </section>

          <section aria-labelledby="menu-heading">
            <h2 id="menu-heading" className="text-xl font-bold">
              A typical tiffin
            </h2>
            <ul className="mt-4 divide-y divide-line rounded-2xl border border-line">
              {kitchen.sampleMenu.map((item) => (
                <li key={item} className="px-4 py-3">
                  {item}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line p-5 shadow-sm">
            <h2 className="text-lg font-bold">This is a sample kitchen</h2>
            <SignedInSwitch signedOut={<SignUpPrompt />} signedIn={<AccountPrompt />} />
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-sm text-muted">Weigh it up against others</span>
              <CompareToggle slug={kitchen.slug} name={kitchen.name} />
            </div>
          </div>
        </aside>
      </div>
      <CompareTray names={DEMO_KITCHEN_NAMES} />
    </div>
  );
}

function SignUpPrompt() {
  return (
    <>
      <p className="mt-1 text-sm text-muted">Sign up to see the real kitchens that deliver to your city.</p>
      <ButtonLink href="/signup" className="mt-4 w-full">
        Sign up
      </ButtonLink>
    </>
  );
}

/** Logged in, it never asks to sign up again (founder, 2026-12-24): it points to real kitchens in their city. */
async function AccountPrompt() {
  const account = await waitlistAccount();
  if (!account) return <SignUpPrompt />;
  const city = account.entry?.city;
  return (
    <>
      <p className="mt-1 text-sm text-muted">
        You&apos;re logged in as <span className="font-semibold text-ink">{account.email}</span>. See the real
        kitchens that deliver {city ? `to ${shortCityLabel(city)}` : "to you"}.
      </p>
      <ButtonLink href={city ? `/kitchens?city=${city}` : "/kitchens"} className="mt-4 w-full">
        See real kitchens
      </ButtonLink>
    </>
  );
}

type Choice = { key: string; name: string; meals: number; priceCents: number };

/** What ordering looks like, with sample numbers. Nothing is ordered and nothing is paid. */
function SampleOrder({ kitchenName, slug, choice }: { kitchenName: string; slug: string; choice: Choice }) {
  return (
    <div id="sample-order" className="mt-5 scroll-mt-24 rounded-2xl border-2 border-dashed border-steel p-5">
      <p role="status" className="rounded-xl bg-turmeric-soft p-3 font-semibold">
        Demo only: this is a sample kitchen, so nothing is ordered and no payment is taken.
      </p>
      <h3 className="mt-4 text-lg font-bold">Your sample order</h3>
      <p className="text-sm text-muted">
        {choice.name} from {kitchenName} ({choice.meals} {choice.meals === 1 ? "meal" : "meals"})
      </p>
      <dl className="mt-3 space-y-2">
        <div className="flex justify-between">
          <dt>Food</dt>
          <dd>{formatCad(choice.priceCents)}</dd>
        </div>
        <div className="flex justify-between text-muted">
          <dt>Delivery</dt>
          <dd>Set by each kitchen</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-2 font-semibold">
          <dt>Total before delivery</dt>
          <dd>{formatCad(choice.priceCents)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-muted">
        With a real kitchen you would next pick your first day, add your address and pay online. The kitchen
        then confirms and delivers each meal on its days.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <ButtonLink href="/kitchens">See real kitchens</ButtonLink>
        <ButtonLink href={`/demo/kitchens/${slug}#plans-heading`} variant="secondary">
          Clear this sample order
        </ButtonLink>
      </div>
    </div>
  );
}
