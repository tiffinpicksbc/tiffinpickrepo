import Link from "next/link";
import { MealFinder } from "@/components/tiffy/meal-finder";
import { DietMark } from "@/components/demo/demo-chrome";
import { KitchenRow } from "@/components/demo/kitchen-row";
import { LocationButton } from "@/components/demo/location-button";
import { CityOptions } from "@/components/forms/form-parts";
import { SignUp } from "@/components/forms/sign-up";
import { JsonLd } from "@/components/json-ld";
import { Faq, FAQ, faqJsonLd } from "@/components/landing/faq";
import { EditorialHero } from "@/components/landing/editorial-hero";
import { HeroDelivery } from "@/components/landing/hero-delivery";
import { KitchenOrbitLazy } from "@/components/landing/kitchen-orbit-lazy";
import type { Dish } from "@/components/landing/kitchen-orbit";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { BUILT_IN_CITIES } from "@/lib/constants/cities";
import { DIETS } from "@/lib/constants/options";
import { MEAL_STYLES } from "@/lib/constants/meal-styles";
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
import { samplePlate } from "@/lib/demo/photos";
import { shortCityLabel } from "@/lib/constants/cities";
import { cityOptions } from "@/server/cities";
import { homeDesign } from "@/server/kitchens";

// Four kinds of meal as picture tiles in the hero (founder, 2026-12-24: "One indian, gym, protein based, Punjabi
// tiffin"). Each opens the kitchens with that meal style.
const mealTiles = [
  {
    label: "Indian thali",
    style: "indian",
    image: "indian",
    alt: "A home-style Indian thali: dal, paneer, sabzi, rice, rotis, raita and pickle in small steel bowls.",
  },
  {
    label: "Gym meal prep",
    style: "high_protein",
    image: "gym",
    alt: "Takeaway meal-prep bowls of paneer and chicken tikka over rice, with a yogurt dip and salad.",
  },
  {
    label: "Veg protein bowl",
    style: "high_protein",
    image: "vegprotein",
    alt: "A bowl of pan-seared paneer, chickpeas, black lentils, salad and rice.",
  },
  {
    label: "Punjabi tiffin",
    style: "indian",
    image: "punjabi",
    alt: "A home-style Punjabi spread in steel bowls: dal, aloo gobi, chole, rice, salad and lime.",
  },
] as const;

// What do you feel like? Every meal style, the diets and a trial meal.
const craveLinks: { href: string; label: string; veg?: boolean }[] = [
  ...MEAL_STYLES.map((s) => ({ href: `/kitchens?style=${s.value}`, label: s.label })),
  ...DIETS.filter((d) => d.value !== "no_preference").map((d) => ({
    href: `/kitchens?diet=${d.value}`,
    label: d.label,
    veg: d.value === "veg" || d.value === "jain",
  })),
  { href: "/kitchens?trial=1", label: "Try one meal" },
];

// Three sample kitchens for the comparison preview, all delivering to Surrey.
const comparePreview = ["newton-family-rasoi", "fleetwood-veg-tiffin", "willoughby-rasoi"]
  .map(findDemoKitchen)
  .filter((k): k is DemoKitchen => Boolean(k));

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  url: site.url,
  logo: `${site.url}/icon.svg`,
  description: site.description,
  areaServed: BUILT_IN_CITIES.map((c) => ({ "@type": "City", name: c.short })),
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  url: site.url,
  inLanguage: "en-CA",
};

// The kitchen carousel of the new desktop design (founder, 2026-12-24: "it should be all kitchens"). Sample kitchens
// for now, marked "Sample", with their sample pictures; real kitchens join it once they have their own photos (never
// a sample picture for a real kitchen).
const ACCENTS = ["#e7b9a5", "#b9d4c0", "#efd29a", "#c9c3e6", "#f2b8b8", "#b7d3e3", "#d9c7a7", "#cfe0a8"];
const orbitKitchens = (kitchens: readonly DemoKitchen[]): Dish[] => {
  const used = new Set<string>();
  return kitchens.map((k, i) => {
    const words = k.name.split(" ");
    const photo = samplePlate(k, used);
    used.add(photo.src);
    return {
      title: words.slice(0, -1).join(" ") || k.name,
      subtitle: words.length > 1 ? words[words.length - 1] : "",
      image: photo.src,
      alt: photo.alt,
      eyebrow: `${k.cuisine} home food, sample kitchen`,
      label: k.name,
      badge: "Sample",
      href: `/demo/kitchens/${k.slug}`,
      compareHref: `/demo/compare?k=${k.slug}`,
      chef: k.name,
      kitchen: `In ${shortCityLabel(k.city)}, delivers ${k.days}`,
      description: `${k.about} Trial meal ${formatCad(k.trialPriceCents)}.`,
      ingredients: [...k.sampleMenu],
      accent: ACCENTS[i % ACCENTS.length],
    };
  });
};

export default async function HomePage() {
  const [cities, design] = await Promise.all([cityOptions(), homeDesign()]);
  // "editorial": the new desktop design; phones look the same either way (founder, 2026-12-24, switched at /admin/site).
  const editorial = design === "editorial";
  const featured = sortDemoKitchens([...DEMO_KITCHENS], "per_meal").slice(0, 8);
  const lowestPerMeal = Math.min(...comparePreview.map(lowestPerMealCents));
  const lowestTrial = Math.min(...comparePreview.map((k) => k.trialPriceCents));

  return (
    <div data-home={editorial ? "editorial" : undefined}>
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={websiteJsonLd} />
      <JsonLd data={faqJsonLd(FAQ)} />

      {/* Phones (founder, 2026-12-24: the first screen was all text): headline, then the meal pictures as a swipe row,
          then the city box, so food and the button are on the first screen. Desktop: text left, pictures right. */}
      {editorial && <EditorialHero cities={cities} />}
      <section
        className={cn(
          "mx-auto grid max-w-6xl items-center gap-x-14 gap-y-6 px-4 pt-6 pb-14 sm:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-y-8",
          editorial && "lg:hidden",
        )}
      >
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <h1 className="font-display text-[2.15rem] leading-[1.05] text-balance sm:text-6xl lg:text-[4.1rem]">
            Tiffin and meal plans from local kitchens near you
          </h1>
          <p className="mt-3 font-semibold sm:mt-4 sm:text-xl">
            Traditional Indian tiffin, balanced meals and high-protein plans, cooked fresh and brought to you.
          </p>
          <p className="mt-3 hidden max-w-xl text-lg leading-snug text-muted sm:block">
            Compare local kitchens across Metro Vancouver and the Fraser Valley by price, menu and delivery
            days. We check every kitchen&apos;s food permit before it&apos;s listed. Made for students, open
            to everyone.
          </p>
        </div>

        <div className="order-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:self-start">
          <form action="/kitchens" className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label htmlFor="hero-city" className="mb-1 block font-semibold">
                Where should it come?
              </label>
              <Select id="hero-city" name="city" defaultValue="" className="font-semibold">
                <CityOptions placeholder="Choose your city" cities={cities} />
              </Select>
            </div>
            <Button type="submit" className="self-end">
              Find kitchens
            </Button>
            <div className="sm:col-span-2">
              <LocationButton selectId="hero-city" />
            </div>
          </form>
          <p className="mt-3 text-sm text-muted">
            New kitchens show up as they join.{" "}
            <Link href="/demo" className="font-semibold text-brand underline-offset-4 hover:underline">
              See a preview with sample kitchens
            </Link>
            .
          </p>
        </div>

        <figure className="order-2 w-full min-w-0 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* Four kinds of meal as equal tiles (founder, 2026-12-24: not only Indian, and not a meal-prep company).
              General pictures made for us, never shown as any kitchen's own food. */}
          <ul className="scroll-row -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0">
            {mealTiles.map((t, i) => (
              <li key={t.image} className="w-[29vw] max-w-36 shrink-0 snap-start sm:w-auto sm:max-w-none">
                <Link href={`/kitchens?style=${t.style}`} className="group block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- vinext serves local images as plain <img> */}
                  <img
                    src={`/images/style-${t.image}-320.webp`}
                    srcSet={`/images/style-${t.image}-320.webp 320w, /images/style-${t.image}-640.webp 640w`}
                    sizes="(min-width: 1024px) 17rem, (min-width: 640px) 46vw, 29vw"
                    width={640}
                    height={640}
                    alt={t.alt}
                    fetchPriority={i === 0 ? "high" : "auto"}
                    className="aspect-square h-auto w-full rounded-2xl object-cover shadow-sm transition group-hover:shadow-md"
                  />
                  <span className="mt-1.5 block text-center text-sm leading-tight font-semibold group-hover:text-brand sm:mt-2 sm:text-base">
                    {t.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <figcaption className="mt-2 text-xs text-muted sm:mt-3 sm:text-sm">
            Illustrations. Each kitchen shows its own food on its page.
          </figcaption>
        </figure>
      </section>

      <section aria-labelledby="crave-heading" className="mx-auto max-w-6xl px-4 pt-6">
        <h2 id="crave-heading" className="text-xl font-bold">
          What do you feel like?
        </h2>
        <ul className="scroll-row -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          {craveLinks.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-cream px-5 font-semibold whitespace-nowrap hover:bg-line"
              >
                {c.veg !== undefined && <DietMark veg={c.veg} />}
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
        <MealFinder />
      </section>

      {/* the carousel on phones with either design, and on computers with the new one */}
      <section aria-labelledby="orbit-heading" className={cn("mt-16 lg:mt-24", !editorial && "lg:hidden")}>
        <h2
          id="orbit-heading"
          className="ed-section-title mx-auto max-w-3xl px-4 text-center font-display text-4xl"
        >
          Kitchens near you
        </h2>
        <p className="mx-auto mt-3 max-w-xl px-4 text-center text-lg text-muted">
          Sample kitchens, made up to show how Tiffin Picks will work. Scroll or swipe to meet each one.
        </p>
        <div className="ed-orbit mt-6">
          <KitchenOrbitLazy kitchens={orbitKitchens(featured)} backdrop="/images/plates/room.webp" />
        </div>
      </section>
      <div className={cn("mx-auto hidden max-w-6xl px-4", !editorial && "lg:block")}>
        <KitchenRow
          title="A preview of what you'll find"
          note="Sample kitchens, made up to show how Tiffin Picks will work."
          kitchens={featured}
          moreHref="/demo"
        />
      </div>

      <section aria-labelledby="compare-heading" className="mx-auto mt-20 max-w-6xl px-4">
        <div
          data-panel
          className="grid items-center gap-10 border-t-2 border-steel pt-10 lg:grid-cols-[1fr_1.3fr]"
        >
          <div>
            <h2 id="compare-heading" className="font-display text-4xl leading-tight">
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
            className="overflow-x-auto rounded-lg border border-steel bg-surface"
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

      <section aria-labelledby="door-heading" className="mx-auto mt-20 max-w-5xl px-4">
        <h2 id="door-heading" className="font-display text-4xl leading-tight">
          From their kitchen to your door
        </h2>
        <figure className="mt-6">
          <HeroDelivery />
          <figcaption className="mt-2 text-muted">
            You order, a kitchen near you cooks it, and the kitchen brings it to your door in its own car. We
            don&apos;t cook or deliver: we help you find the kitchen.
          </figcaption>
        </figure>
      </section>

      <section id="join" aria-labelledby="join-heading" className="mx-auto mt-20 max-w-6xl scroll-mt-20 px-4">
        <div className="grid gap-8 rounded-3xl bg-brand p-6 text-white sm:p-10 lg:grid-cols-[1fr_1.2fr] lg:gap-12">
          <div>
            <h2 id="join-heading" className="font-display text-4xl leading-tight">
              Sign up
            </h2>
            <p className="mt-3 text-lg text-white/85">
              Takes 20 seconds, no password. Tell us your city and see the kitchens that deliver there. New
              kitchens show up as they join.
            </p>
            <p className="mt-6 text-white/90">We email you only if you say so. Unsubscribe any time.</p>
          </div>
          <div className="rounded-2xl bg-surface p-5 text-ink shadow-xl sm:p-6">
            <SignUp cities={cities} />
          </div>
        </div>
      </section>

      <section aria-labelledby="vendors-heading" className="mx-auto mt-20 max-w-6xl px-4">
        <div data-panel className="grid gap-8 border-t-2 border-steel pt-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="vendors-heading" className="font-display text-4xl leading-tight">
              Cook tiffin or catering from your kitchen?
            </h2>
            <p className="mt-3 max-w-xl text-lg text-muted">
              Students and families near you are already asking for home-style food. See how many are waiting
              in your cities before you join, set your own menu and prices, and keep delivering your own way.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/vendors">Register your interest</ButtonLink>
              <ButtonLink href="/demo/kitchen-dashboard" variant="secondary">
                See the kitchen dashboard
              </ButtonLink>
            </div>
          </div>
          <p className="self-start border-l-2 border-steel pl-5 text-lg lg:mt-14">
            In the sample dashboard, {DASHBOARD_KITCHEN.name} has{" "}
            <span className="font-semibold">{DEMO_DELIVERIES.length} meals to deliver tomorrow</span>, and{" "}
            <span className="font-semibold">{DEMO_WAITLIST_NEARBY} people</span> are waiting for tiffin in its
            cities. Orders close at {DASHBOARD_KITCHEN.orderBy}.
          </p>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-heading" className="mx-auto mt-20 max-w-3xl scroll-mt-20 px-4">
        <h2 id="faq-heading" className="mb-6 font-display text-4xl leading-tight">
          Frequently asked questions
        </h2>
        <Faq items={FAQ} />
      </section>
    </div>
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
