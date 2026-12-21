import Link from "next/link";
import { DietMark } from "@/components/demo/demo-chrome";
import { KitchenRow } from "@/components/demo/kitchen-row";
import { LocationButton } from "@/components/demo/location-button";
import { ThaliArt } from "@/components/demo/thali-art";
import { CityOptions } from "@/components/forms/form-parts";
import { CustomerWaitlistForm } from "@/components/forms/customer-waitlist-form";
import { JsonLd } from "@/components/json-ld";
import { Faq, FAQ, faqJsonLd } from "@/components/landing/faq";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { CITIES, shortCityLabel } from "@/lib/constants/cities";
import { DIETS } from "@/lib/constants/options";
import { DEMO_DELIVERIES, DEMO_WAITLIST_NEARBY } from "@/lib/demo/dashboard";
import {
  DASHBOARD_KITCHEN,
  DEMO_KITCHENS,
  findDemoKitchen,
  formatCad,
  lowestPerMealCents,
  sortDemoKitchens,
  type DemoKitchen,
} from "@/lib/demo/kitchens";
import { site } from "@/lib/site";

const steps = [
  {
    icon: "search",
    title: "Compare kitchens near you",
    body: "See price per meal, plans, menus, diet options and delivery days side by side.",
  },
  {
    icon: "calendar",
    title: "Pick a plan that fits",
    body: "Start with a trial meal, then choose weekly or monthly. Pause or skip when your schedule changes.",
  },
  {
    icon: "home",
    title: "The kitchen delivers to you",
    body: "Local kitchens cook fresh and deliver to your door, at home, at work or near campus.",
  },
] as const;

const reasons = [
  { title: "Permit checked", body: "We list a kitchen only after checking its food permit documents." },
  { title: "Clear prices", body: "Plan rules and delivery fees shown up front, before you pay." },
  {
    title: "Made for students, open to all",
    body: "Budget-friendly plans for students, professionals, families and anyone who misses home food.",
  },
];

const dietLinks = DIETS.filter((d) => d.value !== "no_preference");

// Three sample kitchens for the comparison preview, all delivering to Surrey.
const comparePreview = ["newton-family-rasoi", "fleetwood-veg-tiffin", "willoughby-rasoi"]
  .map(findDemoKitchen)
  .filter((k): k is DemoKitchen => Boolean(k));
const heroKitchen = DEMO_KITCHENS[0];

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  url: site.url,
  logo: `${site.url}/icon.svg`,
  description: site.description,
  areaServed: CITIES.map((c) => ({ "@type": "City", name: shortCityLabel(c.value) })),
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  url: site.url,
  inLanguage: "en-CA",
};

export default function HomePage() {
  const featured = sortDemoKitchens([...DEMO_KITCHENS], "per_meal").slice(0, 8);
  const lowestPerMeal = Math.min(...comparePreview.map(lowestPerMealCents));
  const lowestTrial = Math.min(...comparePreview.map((k) => k.trialPriceCents));

  return (
    <>
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={websiteJsonLd} />
      <JsonLd data={faqJsonLd(FAQ)} />

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-14 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div>
          <p className="text-sm font-semibold text-brand">
            Launching in Metro Vancouver and the Fraser Valley
          </p>
          <h1 className="mt-3 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-6xl">
            Home-style Indian tiffin from kitchens near you
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Made for students, open to everyone. Compare prices, menus and delivery from local tiffin
            kitchens, then order from kitchens whose food permits we have checked.
          </p>

          <form
            action="/demo"
            className="mt-8 grid gap-3 rounded-2xl border border-line p-3 shadow-lg shadow-black/5 sm:grid-cols-[1fr_auto]"
          >
            <div>
              <label htmlFor="hero-city" className="mb-1 block px-1 text-xs font-semibold text-muted">
                Deliver to
              </label>
              <Select id="hero-city" name="city" defaultValue="" className="border-0 bg-cream font-semibold">
                <CityOptions placeholder="Choose where you live" />
              </Select>
            </div>
            <Button type="submit" className="self-end">
              Find kitchens
            </Button>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <LocationButton selectId="hero-city" />
            </div>
          </form>
          <p className="mt-3 text-sm text-muted">
            Ordering opens at launch. Until then you can browse a preview with sample kitchens.
          </p>
        </div>

        <div className="relative">
          <div className="aspect-[4/3] overflow-hidden rounded-3xl">
            <ThaliArt id="hero" menu={heroKitchen.sampleMenu} />
          </div>
          <div className="absolute -bottom-6 left-4 w-64 rounded-2xl border border-line bg-surface p-4 shadow-xl sm:left-6">
            <p className="text-xs font-semibold text-muted uppercase">Sample kitchen</p>
            <p className="mt-1 font-semibold">{heroKitchen.name}</p>
            <p className="text-sm text-muted">
              {heroKitchen.cuisine} · {heroKitchen.days}
            </p>
            <p className="mt-2 text-sm">
              From <span className="font-semibold">{formatCad(lowestPerMealCents(heroKitchen))}</span>
              <span className="text-muted"> per meal</span>
            </p>
          </div>
          <div className="absolute top-4 right-4 rounded-full bg-surface px-3 py-1.5 text-sm font-semibold shadow-lg">
            Trial meal {formatCad(heroKitchen.trialPriceCents)}
          </div>
        </div>
      </section>

      <section aria-labelledby="diet-heading" className="mx-auto max-w-6xl px-4 pt-6">
        <h2 id="diet-heading" className="text-xl font-bold">
          What do you eat?
        </h2>
        <ul className="scroll-row -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          {dietLinks.map((d) => (
            <li key={d.value}>
              <Link
                href={`/demo?diet=${d.value}`}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-cream px-5 font-semibold whitespace-nowrap hover:bg-line"
              >
                <DietMark veg={d.value === "veg" || d.value === "jain"} />
                {d.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mx-auto max-w-6xl px-4">
        <KitchenRow
          title="A preview of what you'll find"
          note="Sample kitchens, made up to show how Tiffin Picks will work."
          kitchens={featured}
          moreHref="/demo"
        />
      </div>

      <section aria-labelledby="compare-heading" className="mx-auto mt-20 max-w-6xl px-4">
        <div className="grid items-center gap-10 rounded-3xl bg-cream p-6 sm:p-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 id="compare-heading" className="text-3xl font-bold tracking-tight">
              Compare before you commit
            </h2>
            <p className="mt-3 text-lg text-muted">
              Put up to three kitchens side by side: trial price, price per meal, plans, diets, delivery days
              and what a typical tiffin looks like.
            </p>
            <ButtonLink
              href={`/demo/compare?k=${comparePreview.map((k) => k.slug).join(",")}`}
              className="mt-6"
            >
              Try comparing kitchens
            </ButtonLink>
          </div>
          <div
            role="region"
            aria-label="Comparison preview"
            tabIndex={0}
            className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm"
          >
            <table className="w-full min-w-[420px] text-left text-sm">
              <caption className="sr-only">Comparison preview with three sample kitchens</caption>
              <thead>
                <tr className="border-b border-line">
                  <td className="p-3" />
                  {comparePreview.map((k) => (
                    <th key={k.slug} scope="col" className="p-3 align-bottom font-semibold">
                      {k.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <CompareRow
                  label="Trial meal"
                  kitchens={comparePreview}
                  value={(k) => k.trialPriceCents}
                  best={lowestTrial}
                />
                <CompareRow
                  label="Per meal on a plan"
                  kitchens={comparePreview}
                  value={lowestPerMealCents}
                  best={lowestPerMeal}
                />
                <tr className="border-t border-line">
                  <th scope="row" className="p-3 font-medium text-muted">
                    Delivery days
                  </th>
                  {comparePreview.map((k) => (
                    <td key={k.slug} className="p-3">
                      {k.days}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        aria-labelledby="how-heading"
        className="mx-auto mt-20 max-w-6xl scroll-mt-20 px-4"
      >
        <h2 id="how-heading" className="text-3xl font-bold tracking-tight">
          How it works
        </h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.title}>
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <StepIcon name={s.icon} />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <ul className="mt-12 grid gap-6 border-t border-line pt-8 sm:grid-cols-3">
          {reasons.map((r) => (
            <li key={r.title} className="flex gap-3">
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
                <span className="block font-semibold">{r.title}</span>
                <span className="block text-sm text-muted">{r.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section id="join" aria-labelledby="join-heading" className="mx-auto mt-20 max-w-6xl scroll-mt-20 px-4">
        <div className="grid gap-8 rounded-3xl bg-brand p-6 text-white sm:p-10 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
          <div>
            <h2 id="join-heading" className="text-3xl font-bold tracking-tight">
              Join the waitlist
            </h2>
            <p className="mt-3 text-lg text-white/85">
              Takes 20 seconds. Tell us your city and we&apos;ll bring kitchens to the cities with the most
              interest first.
            </p>
            <ul className="mt-6 space-y-2 text-white/90">
              <li>· One email when we launch in your city</li>
              <li>· No spam, unsubscribe any time</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-surface p-5 text-ink shadow-xl sm:p-6">
            <CustomerWaitlistForm />
          </div>
        </div>
      </section>

      <section aria-labelledby="vendors-heading" className="mx-auto mt-20 max-w-6xl px-4">
        <div className="grid items-center gap-8 rounded-3xl bg-ink p-6 text-white sm:p-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="vendors-heading" className="text-3xl font-bold tracking-tight">
              Run a tiffin kitchen or catering business?
            </h2>
            <p className="mt-3 max-w-xl text-white/80">
              Get discovered by students and families near you. See how many people in your cities want tiffin
              before you join, and keep delivering your own way.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/vendors">Register your interest</ButtonLink>
              <ButtonLink
                href="/demo/kitchen-dashboard"
                variant="secondary"
                className="border-white/30 bg-transparent text-white hover:border-white"
              >
                See the kitchen dashboard
              </ButtonLink>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-ink">
            {[
              [String(DEMO_DELIVERIES.length), "meals to deliver tomorrow"],
              [String(DEMO_WAITLIST_NEARBY), "people waiting in your cities"],
              [formatCad(DASHBOARD_KITCHEN.plans[0].priceCents), "your weekly plan"],
              [DASHBOARD_KITCHEN.orderBy.replace(" the day before", ""), "order cut-off"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl bg-surface p-4">
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="block text-2xl font-bold">{value}</span>
                  <span className="block text-sm text-muted">{label}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-white/60 lg:col-start-2">
            Sample numbers from the kitchen dashboard preview.
          </p>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-heading" className="mx-auto mt-20 max-w-3xl scroll-mt-20 px-4">
        <h2 id="faq-heading" className="mb-6 text-3xl font-bold tracking-tight">
          Frequently asked questions
        </h2>
        <Faq items={FAQ} />
      </section>
    </>
  );
}

function CompareRow({
  label,
  kitchens,
  value,
  best,
}: {
  label: string;
  kitchens: readonly DemoKitchen[];
  value: (k: DemoKitchen) => number;
  best: number;
}) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="p-3 font-medium text-muted">
        {label}
      </th>
      {kitchens.map((k) => (
        <td key={k.slug} className={cn("p-3 font-semibold", value(k) === best && "bg-brand-soft text-brand")}>
          {formatCad(value(k))}
          {value(k) === best && <span className="sr-only"> (lowest)</span>}
        </td>
      ))}
    </tr>
  );
}

function StepIcon({ name }: { name: (typeof steps)[number]["icon"] }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
      {name === "search" && (
        <>
          <circle cx="11" cy="11" r="6.5" {...common} />
          <path d="m20 20-4.2-4.2" {...common} />
        </>
      )}
      {name === "calendar" && (
        <>
          <rect x="3.5" y="5" width="17" height="15" rx="2.5" {...common} />
          <path d="M3.5 10h17M8 3v4M16 3v4" {...common} />
        </>
      )}
      {name === "home" && <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" {...common} />}
    </svg>
  );
}
