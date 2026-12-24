import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Indian catering from local kitchens",
  description:
    "Ask local kitchens and caterers across Metro Vancouver and the Fraser Valley to quote for your party, puja or office lunch. Compare menus and prices, then book one.",
  alternates: { canonical: "/catering" },
};

const steps = [
  {
    title: "Tell kitchens about your event",
    body: "The date, when the food should arrive, how many guests, diets and a budget if you have one. Your name and address stay private.",
  },
  {
    title: "Compare quotes",
    body: "Kitchens that cater and deliver to your city send a menu and a price. We email you each one.",
  },
  {
    title: "Book one and pay",
    body: "Pay the full amount online. The kitchen confirms; if it can't, you get a full refund and can pick another quote.",
  },
  {
    title: "The kitchen brings it",
    body: "On the day, the kitchen cooks and delivers. Any problem is between you and the kitchen, under its own policy.",
  },
];

export default function CateringPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 pb-16 sm:pt-16">
      <h1 className="font-display text-5xl leading-[1.05] text-balance sm:text-6xl">
        Catering from kitchens near you
      </h1>
      <p className="mt-5 max-w-2xl text-lg text-muted">
        Birthdays, pujas, graduations and office lunches for 10 guests or more. Local kitchens whose food
        permits we&apos;ve checked quote for your event, and you choose.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/account/catering/new">Ask for quotes</ButtonLink>
        <ButtonLink href="/vendors" variant="secondary">
          I cater: join as a kitchen
        </ButtonLink>
      </div>

      <h2 className="mt-16 font-display text-4xl leading-tight">How catering works</h2>
      <ol className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.title} className="border-t-2 border-steel pt-4">
            <h3 className="text-lg font-semibold">{s.title}</h3>
            <p className="mt-1 text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10 max-w-2xl text-muted">
        Ordering opens one city at a time. You&apos;ll need to sign in with your email to send a request.
      </p>
    </div>
  );
}
