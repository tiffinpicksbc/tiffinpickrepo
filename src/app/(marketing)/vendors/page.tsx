import Link from "next/link";
import type { Metadata } from "next";
import { KitchenInterestForm } from "@/components/forms/kitchen-interest-form";
import { HealthAuthorityGuide } from "@/components/landing/health-authority-guide";

export const metadata: Metadata = {
  title: "For tiffin kitchens and caterers",
  description:
    "Get discovered by students, professionals and families looking for tiffin across Metro Vancouver and the Fraser Valley. Register your kitchen's interest in Tiffin Picks.",
  alternates: { canonical: "/vendors" },
};

const benefits = [
  {
    title: "Get discovered by people near you",
    body: "Students, professionals and families compare kitchens by city, diet and budget, and find yours.",
  },
  {
    title: "See real demand first",
    body: "We share how many people in the cities you deliver to have joined the waitlist.",
  },
  {
    title: "Keep delivering your way",
    body: "You cook and deliver. We handle listings, ordering and payments.",
  },
];

export default function VendorsPage() {
  return (
    <>
      <div className="mx-auto grid max-w-6xl gap-12 px-4 pt-10 pb-6 sm:pt-16 lg:grid-cols-[1fr_1.05fr]">
        <section aria-labelledby="vendors-intro">
          <p className="text-sm font-semibold text-brand">For tiffin kitchens and caterers</p>
          <h1
            id="vendors-intro"
            className="mt-3 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl"
          >
            Get discovered by people near you.
          </h1>
          <p className="mt-5 text-lg text-muted">
            Tiffin Picks is building a marketplace for tiffin and catering kitchens across Metro Vancouver and
            the Fraser Valley. Tell us about your kitchen in under a minute and we&apos;ll be in touch before
            we launch.
          </p>
          <ul className="mt-8 space-y-6">
            {benefits.map((b) => (
              <li key={b.title} className="flex gap-4">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-1 size-5 shrink-0 text-brand">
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
                  <span className="block font-semibold">{b.title}</span>
                  <span className="mt-0.5 block text-muted">{b.body}</span>
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/kitchen/login"
            className="mt-8 flex items-center justify-between gap-4 rounded-2xl bg-brand p-5 text-white hover:bg-brand-dark"
          >
            <span>
              <span className="block font-semibold">Have your permit? Set up your kitchen</span>
              <span className="block text-sm text-white/85">
                Upload your documents and we&apos;ll check them.
              </span>
            </span>
            <span aria-hidden="true" className="text-xl">
              →
            </span>
          </Link>
          <Link
            href="/demo/kitchen-dashboard"
            className="mt-3 flex items-center justify-between gap-4 rounded-2xl border border-line p-5 hover:border-ink"
          >
            <span>
              <span className="block font-semibold">See what your dashboard will look like</span>
              <span className="block text-sm text-muted">Orders, daily delivery list, menu and prices.</span>
            </span>
            <span aria-hidden="true" className="text-xl">
              →
            </span>
          </Link>
          <p className="mt-6 rounded-2xl bg-cream p-5 text-sm text-muted">
            Before any kitchen goes live, our team checks its food permit documents. Don&apos;t have a permit
            yet? You can still register your interest.{" "}
            <a href="#permits" className="font-semibold text-brand underline">
              What you need for a permit
            </a>
          </p>
        </section>

        <section
          id="register"
          aria-labelledby="vendor-form-heading"
          className="scroll-mt-20 self-start rounded-3xl border border-line p-5 shadow-xl shadow-black/5 sm:p-8 lg:sticky lg:top-24"
        >
          <h2 id="vendor-form-heading" className="mb-6 text-2xl font-bold tracking-tight">
            Register your interest
          </h2>
          <KitchenInterestForm />
        </section>
      </div>
      <HealthAuthorityGuide />
    </>
  );
}
