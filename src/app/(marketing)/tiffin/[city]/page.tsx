import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CustomerWaitlistForm } from "@/components/forms/customer-waitlist-form";
import { JsonLd } from "@/components/json-ld";
import { CAMPUSES } from "@/lib/constants/campuses";
import { BUILT_IN_CITIES, cityAreas, cityFromSlug, citySlug, REGIONS } from "@/lib/constants/cities";
import { site } from "@/lib/site";
import { liveKitchens, openCities, prospectCount } from "@/server/kitchens";
import { cityOptions } from "@/server/cities";

// One page per service city, for people searching "tiffin service in <city>". These pages make no claim that
// kitchens are already there: they explain the launch and collect waitlist sign-ups for that city.

type Params = Promise<{ city: string }>;

// Built-in cities are built ahead; cities admins add are rendered when first asked for.
export function generateStaticParams() {
  return BUILT_IN_CITIES.map((c) => ({ city: citySlug(c.value) }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const city = cityFromSlug((await params).city, await cityOptions());
  if (!city) return {};
  const name = city.short;
  return {
    title: `Indian tiffin service in ${name}`,
    description: `Home-style Indian tiffin from local kitchens that deliver in ${name}. Compare prices, menus and delivery days. Made for students, open to everyone. Join the waitlist.`,
    alternates: { canonical: `/tiffin/${citySlug(city.value)}` },
  };
}

const expectations = [
  {
    title: "Compare kitchens that deliver to you",
    body: "Price per meal, plans, menus, diets and delivery days, side by side.",
  },
  {
    title: "Start with a trial meal",
    body: "Then pick a weekly or monthly plan, and pause when you need to.",
  },
  {
    title: "Only permit-checked kitchens",
    body: "We list a kitchen only after checking its food permit documents. Kitchens cook and deliver themselves.",
  },
];

export default async function CityPage({ params }: { params: Params }) {
  const cities = await cityOptions();
  const city = cityFromSlug((await params).city, cities);
  if (!city) notFound();
  const name = city.short;
  const areas = cityAreas(city.value);
  const campuses = CAMPUSES.filter((c) => c.city === city.value);
  const region = REGIONS.find((r) => r.value === city.region)!;
  const nearby = cities.filter((c) => c.region === city.region && c.value !== city.value);
  const url = `${site.url}/tiffin/${citySlug(city.value)}`;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-6">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: site.name, item: site.url },
            { "@type": "ListItem", position: 2, name: "Cities", item: `${site.url}/tiffin` },
            { "@type": "ListItem", position: 3, name, item: url },
          ],
        }}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <ol className="flex flex-wrap gap-1.5">
          <li>
            <Link href="/tiffin" className="hover:text-ink hover:underline">
              Cities
            </Link>
            <span aria-hidden="true"> /</span>
          </li>
          <li aria-current="page" className="font-semibold text-ink">
            {name}
          </li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <section aria-labelledby="city-heading">
          <p className="text-sm font-semibold text-brand">Coming to {name}</p>
          <h1 id="city-heading" className="mt-3 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl">
            Indian tiffin in {name}
          </h1>
          <p className="mt-5 text-lg text-muted">
            Home-style tiffin from local kitchens that deliver in {name}
            {areas.length > 0 && <>, including {areas.join(", ").replace(/, ([^,]+)$/, " and $1")}</>}. Made
            for students, open to everyone. We&apos;re signing up kitchens now and will launch first in the
            cities where the most people join the waitlist.
          </p>
          <a
            href="#join"
            className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark lg:hidden"
          >
            Join the {name} waitlist
          </a>

          {campuses.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-muted">Students near</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {campuses.map((c) => (
                  <li key={c.value} className="rounded-full bg-cream px-3 py-1.5 text-sm font-semibold">
                    {c.label}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ul className="mt-8 space-y-5">
            {expectations.map((e) => (
              <li key={e.title} className="flex gap-3">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand">
                  <circle cx="10" cy="10" r="9" fill="currentColor" />
                  <path
                    d="M6 10.2l2.6 2.6L14 7.4"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span>
                  <span className="block font-semibold">{e.title}</span>
                  <span className="mt-0.5 block text-muted">{e.body}</span>
                </span>
              </li>
            ))}
          </ul>

          <Suspense fallback={<DemoLink city={city.value} />}>
            <KitchensHere city={city.value} name={name} />
          </Suspense>
        </section>

        <section
          id="join"
          aria-labelledby="join-heading"
          className="scroll-mt-20 self-start rounded-3xl border border-line p-5 shadow-xl shadow-black/5 sm:p-8 lg:sticky lg:top-24"
        >
          <h2 id="join-heading" className="text-2xl font-bold tracking-tight">
            Join the {name} waitlist
          </h2>
          <p className="mt-1 mb-6 text-muted">Takes 20 seconds. We&apos;ll email you when we launch here.</p>
          <CustomerWaitlistForm defaultCity={city.value} cities={cities} />
        </section>
      </div>

      <section aria-labelledby="kitchen-heading" className="mt-16 rounded-3xl bg-ink p-6 text-white sm:p-10">
        <h2 id="kitchen-heading" className="text-2xl font-bold tracking-tight">
          Run a tiffin kitchen in {name}?
        </h2>
        <p className="mt-2 max-w-2xl text-white/80">
          Get discovered by students and families near you, and keep delivering your own way.
        </p>
        <Link
          href="/vendors#register"
          className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark"
        >
          Register your kitchen
        </Link>
      </section>

      <section aria-labelledby="nearby-heading" className="mt-16">
        <h2 id="nearby-heading" className="text-xl font-bold">
          Other cities in {region.label}
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
          {nearby.map((c) => (
            <li key={c.value}>
              <Link
                href={`/tiffin/${citySlug(c.value)}`}
                className="text-muted hover:text-ink hover:underline"
              >
                Tiffin in {c.short}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Live kitchens delivering to the city, once there are any; until then, the demo. */
async function KitchensHere({ city, name }: { city: string; name: string }) {
  const [kitchens, open, found] = await Promise.all([liveKitchens(), openCities(), prospectCount(city)]);
  const count = kitchens.filter((k) => k.cities.includes(city)).length;
  const invited = found > 0 && (
    <p className="mt-8 rounded-2xl bg-brand-soft p-5">
      <span className="block font-semibold">
        We&apos;ve found {found} tiffin {found === 1 ? "service that delivers" : "services that deliver"} to{" "}
        {name}.
      </span>
      <span className="mt-1 block text-sm text-muted">
        We&apos;re inviting them to join. Kitchens show here once they sign up and we&apos;ve checked their
        permit. Join the waitlist to hear when they do.
      </span>
    </p>
  );
  if (count === 0)
    return (
      <>
        {invited}
        <DemoLink city={city} />
      </>
    );
  return (
    <>
      {invited}
      <Link
        href={`/kitchens?city=${city}`}
        className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-brand bg-brand-soft p-5 hover:border-ink"
      >
        <span>
          <span className="block font-semibold">
            {count} {count === 1 ? "kitchen delivers" : "kitchens deliver"} to {name}
          </span>
          <span className="block text-sm text-muted">
            See their plans, prices and menus.
            {!open.includes(city) && ` Ordering opens soon in ${name}.`}
          </span>
        </span>
        <span aria-hidden="true" className="text-xl">
          →
        </span>
      </Link>
    </>
  );
}

function DemoLink({ city }: { city: string }) {
  return (
    <Link
      href={`/demo?city=${city}`}
      className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-line p-5 hover:border-ink"
    >
      <span>
        <span className="block font-semibold">See how it will work</span>
        <span className="block text-sm text-muted">A preview of the site, with made-up sample kitchens.</span>
      </span>
      <span aria-hidden="true" className="text-xl">
        →
      </span>
    </Link>
  );
}
