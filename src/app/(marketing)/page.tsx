import Link from "next/link";
import { CustomerWaitlistForm } from "@/components/forms/customer-waitlist-form";
import { JsonLd } from "@/components/json-ld";
import { Faq, FAQ, faqJsonLd } from "@/components/landing/faq";
import { ButtonLink } from "@/components/ui/button";
import { CITIES, shortCityLabel } from "@/lib/constants/cities";
import { site } from "@/lib/site";

const steps = [
  {
    title: "Compare kitchens near you",
    body: "See price per meal, plans, menus, diet options and delivery days side by side.",
  },
  {
    title: "Pick a plan that fits",
    body: "Start with a trial, then choose weekly or monthly. Pause or skip when your schedule changes.",
  },
  {
    title: "The kitchen delivers to you",
    body: "Local kitchens cook fresh and deliver to your door, at home, at work or near campus. Tiffin Picks handles ordering and payment.",
  },
];

const demos = [
  {
    href: "/demo",
    title: "I want tiffin",
    body: "Pick your city and diet, then compare sample kitchens by price, menu and delivery days.",
    cta: "Browse sample kitchens",
  },
  {
    href: "/demo/kitchen-dashboard",
    title: "I run a kitchen",
    body: "See how you would get orders, manage your menu and get a daily delivery list.",
    cta: "See the kitchen dashboard",
  },
];

const reasons = [
  { title: "Permit checked", body: "We list a kitchen only after checking its food permit documents." },
  { title: "Fair comparisons", body: "Clear prices, plan rules and delivery fees, before you pay." },
  {
    title: "Made for students, open to all",
    body: "Budget-friendly plans and trials for students, professionals, families and anyone who misses home food.",
  },
];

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
  return (
    <>
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={websiteJsonLd} />
      <JsonLd data={faqJsonLd(FAQ)} />

      <section className="mx-auto max-w-5xl px-4 pt-10 pb-12 sm:pt-16">
        <p className="mb-3 inline-block rounded-full bg-turmeric-soft px-3 py-1 text-sm font-semibold">
          Coming soon to Metro Vancouver and the Fraser Valley
        </p>
        <h1 className="max-w-3xl text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
          Home-style Indian tiffin from local kitchens, compared in one place.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Made for students, open to everyone. Compare prices, menus and delivery from tiffin kitchens across
          Metro Vancouver and the Fraser Valley, then order from kitchens whose food permits we have checked.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="#join">Join the waitlist</ButtonLink>
          <ButtonLink href="/demo" variant="secondary">
            See how it works
          </ButtonLink>
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-heading" className="bg-surface py-12">
        <div className="mx-auto max-w-5xl px-4">
          <h2 id="how-heading" className="text-3xl font-extrabold">
            How it works
          </h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-line bg-cream p-6">
                <span
                  aria-hidden="true"
                  className="flex size-10 items-center justify-center rounded-full bg-turmeric font-extrabold"
                >
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="demo-heading" className="mx-auto max-w-5xl px-4 pt-12">
        <h2 id="demo-heading" className="text-3xl font-extrabold">
          See it before it launches
        </h2>
        <p className="mt-2 text-muted">A quick demo with sample kitchens. Pick the side you are on.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {demos.map((d) => (
            <li key={d.href}>
              <Link
                href={d.href}
                className="block h-full rounded-2xl border-2 border-ink bg-surface p-6 hover:bg-turmeric-soft"
              >
                <span className="text-xl font-bold">{d.title}</span>
                <span className="mt-2 block text-muted">{d.body}</span>
                <span className="mt-4 block font-semibold text-saffron underline">{d.cta}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="why-heading" className="mx-auto max-w-5xl px-4 py-12">
        <h2 id="why-heading" className="text-3xl font-extrabold">
          Why Tiffin Picks
        </h2>
        <ul className="mt-8 grid gap-6 sm:grid-cols-3">
          {reasons.map((r) => (
            <li key={r.title} className="border-l-4 border-turmeric pl-4">
              <h3 className="text-lg font-bold">{r.title}</h3>
              <p className="mt-1 text-muted">{r.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="join" aria-labelledby="join-heading" className="scroll-mt-4 bg-turmeric-soft py-12">
        <div className="mx-auto max-w-2xl px-4">
          <h2 id="join-heading" className="text-3xl font-extrabold">
            Join the waitlist
          </h2>
          <p className="mt-2 mb-8 text-muted">
            Takes 20 seconds. Tell us your city and we&apos;ll bring kitchens to the cities with the most
            interest first.
          </p>
          <CustomerWaitlistForm />
        </div>
      </section>

      <section aria-labelledby="vendors-heading" className="mx-auto max-w-5xl px-4 py-12">
        <div className="rounded-3xl bg-ink p-8 text-cream sm:p-12">
          <h2 id="vendors-heading" className="text-3xl font-extrabold">
            Run a tiffin kitchen or catering business?
          </h2>
          <p className="mt-3 max-w-2xl text-cream/85">
            Get discovered by students and families near you. See how many people in your cities want tiffin
            before you join, and keep delivering your own way.
          </p>
          <ButtonLink href="/vendors" className="mt-6">
            Register your interest
          </ButtonLink>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-heading" className="mx-auto max-w-3xl px-4 py-12">
        <h2 id="faq-heading" className="mb-6 text-3xl font-extrabold">
          Frequently asked questions
        </h2>
        <Faq items={FAQ} />
      </section>
    </>
  );
}
