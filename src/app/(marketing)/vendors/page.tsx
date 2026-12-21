import Link from "next/link";
import type { Metadata } from "next";
import { KitchenInterestForm } from "@/components/forms/kitchen-interest-form";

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
      <section className="mx-auto max-w-5xl px-4 pt-10 pb-8 sm:pt-16">
        <h1 className="max-w-3xl text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
          Get discovered by people near you.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Tiffin Picks is building a marketplace for tiffin and catering kitchens across Metro Vancouver and
          the Fraser Valley. Tell us about your kitchen in under a minute and we&apos;ll be in touch before we
          launch.{" "}
          <Link href="/demo/kitchen-dashboard" className="font-semibold text-saffron underline">
            See what your dashboard will look like
          </Link>
          .
        </p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-3">
          {benefits.map((b) => (
            <li key={b.title} className="border-l-4 border-turmeric pl-4">
              <h2 className="text-lg font-bold">{b.title}</h2>
              <p className="mt-1 text-muted">{b.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 max-w-2xl rounded-xl border border-line bg-surface p-4 text-sm text-muted">
          Before any kitchen goes live, our team checks its food permit documents. Don&apos;t have a permit
          yet? You can still register your interest.
          {/* TODO(compliance): confirm permit requirements with Fraser Health and Vancouver Coastal Health. */}
        </p>
      </section>

      <section
        id="register"
        aria-labelledby="vendor-form-heading"
        className="scroll-mt-4 bg-turmeric-soft py-12"
      >
        <div className="mx-auto max-w-2xl px-4">
          <h2 id="vendor-form-heading" className="mb-8 text-3xl font-extrabold">
            Register your interest
          </h2>
          <KitchenInterestForm />
        </div>
      </section>
    </>
  );
}
