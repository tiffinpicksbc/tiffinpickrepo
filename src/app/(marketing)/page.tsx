import { StudentWaitlistForm } from "@/components/forms/student-waitlist-form";
import { JsonLd } from "@/components/json-ld";
import { Faq, faqJsonLd, STUDENT_FAQ } from "@/components/landing/faq";
import { ButtonLink } from "@/components/ui/button";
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
    body: "Local kitchens cook fresh and deliver to your door or near campus. Tiffin Picks handles ordering and payment.",
  },
];

const reasons = [
  { title: "Permit checked", body: "We list a kitchen only after checking its food permit documents." },
  { title: "Fair comparisons", body: "Clear prices, plan rules and delivery fees, before you pay." },
  { title: "Made for students", body: "Budget-friendly plans, trials and delivery near campus." },
];

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  url: site.url,
  logo: `${site.url}/icon.svg`,
  description: site.description,
  areaServed: [
    "Vancouver",
    "Surrey",
    "Burnaby",
    "Richmond",
    "Coquitlam",
    "New Westminster",
    "Langley",
    "Abbotsford",
    "Chilliwack",
  ].map((name) => ({ "@type": "City", name })),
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
      <JsonLd data={faqJsonLd(STUDENT_FAQ)} />

      <section className="mx-auto max-w-5xl px-4 pt-10 pb-12 sm:pt-16">
        <p className="mb-3 inline-block rounded-full bg-turmeric-soft px-3 py-1 text-sm font-semibold">
          Coming soon to Metro Vancouver and the Fraser Valley
        </p>
        <h1 className="max-w-3xl text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
          Home-style Indian tiffin, compared and ordered in one place.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Tiffin Picks helps students find local tiffin services in Vancouver, Surrey, Burnaby and beyond.
          Compare prices, menus and delivery, then order from kitchens whose food permits we have checked.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="#join">Join the student waitlist</ButtonLink>
          <ButtonLink href="/vendors" variant="secondary">
            I run a kitchen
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
            Join the student waitlist
          </h2>
          <p className="mt-2 mb-8 text-muted">
            Tell us where you are and what you like to eat. We&apos;ll bring kitchens to the areas with the
            most interest first.
          </p>
          <StudentWaitlistForm />
        </div>
      </section>

      <section aria-labelledby="vendors-heading" className="mx-auto max-w-5xl px-4 py-12">
        <div className="rounded-3xl bg-ink p-8 text-cream sm:p-12">
          <h2 id="vendors-heading" className="text-3xl font-extrabold">
            Run a tiffin kitchen or catering business?
          </h2>
          <p className="mt-3 max-w-2xl text-cream/85">
            Get discovered by students near you. See how many students in your delivery area want tiffin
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
        <Faq items={STUDENT_FAQ} />
      </section>
    </>
  );
}
