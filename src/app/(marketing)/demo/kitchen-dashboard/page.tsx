import type { Metadata } from "next";
import { DemoNotice, DemoSwitcher, SampleBadge } from "@/components/demo/demo-chrome";
import { KitchenDemoTabs, type DemoTabsData } from "@/components/demo/kitchen-demo-tabs";
import { ButtonLink } from "@/components/ui/button";
import { shortCityLabel } from "@/lib/constants/cities";
import { DEMO_DELIVERIES, DEMO_NEW_ORDERS, DEMO_PAYOUTS, DEMO_WEEK_MENU } from "@/lib/demo/dashboard";
import { DASHBOARD_KITCHEN as kitchen, formatCad, perMealCents } from "@/lib/demo/kitchens";

export const metadata: Metadata = {
  title: "Demo: the kitchen dashboard",
  description: "A preview of what tiffin kitchens will see on Tiffin Picks, using a sample kitchen.",
  alternates: { canonical: "/demo/kitchen-dashboard" },
  robots: { index: false, follow: true },
};

const onboarding = [
  {
    title: "Tell us about your kitchen",
    body: "Name, city, the cities you deliver to and your delivery days.",
  },
  {
    title: "Add your menu and prices",
    body: "A trial meal plus weekly or monthly plans. You set the prices.",
  },
  {
    title: "Upload your food permit",
    body: "From Fraser Health, Vancouver Coastal Health or your local authority.",
  },
  {
    title: "We check it, then you go live",
    body: "Our team reviews your permit documents. Only kitchens we have checked appear to customers.",
  },
];

export default function KitchenDashboardDemo() {
  const data: DemoTabsData = {
    orderBy: kitchen.orderBy.replace(" the day before", " tonight"),
    deliveries: DEMO_DELIVERIES.map((d) => ({ ...d, cityLabel: shortCityLabel(d.city) })),
    menu: DEMO_WEEK_MENU,
    allergens: kitchen.allergens,
    plans: [
      { name: "Trial meal", price: formatCad(kitchen.trialPriceCents) },
      ...kitchen.plans.map((p) => ({
        name: p.name,
        price: formatCad(p.priceCents),
        perMeal: formatCad(perMealCents(p)),
      })),
    ],
    newOrders: DEMO_NEW_ORDERS.map((o) => ({ ...o, paid: formatCad(o.paidCents) })),
    payouts: DEMO_PAYOUTS.map((p) => ({ date: p.date, amount: formatCad(p.amountCents) })),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16">
      <DemoSwitcher current="kitchen" />
      <DemoNotice className="mt-4" />
      <div className="mt-6 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">What your kitchen will see</h1>
        <p className="mt-2 text-lg text-muted">
          You cook and deliver. Tiffin Picks brings you customers, takes orders and payments, and gives you
          one simple list of who to deliver to each day. Try the tabs below: it&apos;s a sample, so nothing is
          saved.
        </p>
      </div>

      <section
        aria-labelledby="dashboard-heading"
        className="mt-8 overflow-hidden rounded-2xl border border-line shadow-[0_20px_50px_-20px_rgba(0,0,0,0.25)]"
      >
        {/* App top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white"
            >
              NR
            </span>
            <div className="min-w-0">
              <h2 id="dashboard-heading" className="truncate font-semibold">
                {kitchen.name}
              </h2>
              <p className="text-xs text-muted">Kitchen dashboard · {shortCityLabel(kitchen.city)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand sm:inline-flex">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
              Taking orders
            </span>
            <SampleBadge />
          </div>
        </div>

        <KitchenDemoTabs data={data} />
      </section>

      <section aria-labelledby="onboarding-heading" className="mt-16">
        <h2 id="onboarding-heading" className="text-2xl font-bold tracking-tight">
          Joining takes four steps
        </h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {onboarding.map((s, i) => (
            <li key={s.title} className="border-t-2 border-ink pt-4">
              <p className="text-sm font-semibold text-muted">Step {i + 1}</p>
              <h3 className="mt-1 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        {/* TODO(compliance): confirm permit requirements with Fraser Health and Vancouver Coastal Health. */}
      </section>

      <section className="mt-16 flex flex-col items-start justify-between gap-4 rounded-2xl bg-ink p-6 text-white sm:flex-row sm:items-center sm:p-8">
        <div>
          <h2 className="text-xl font-bold">Run a tiffin kitchen?</h2>
          <p className="mt-1 text-white/80">
            Register your interest in under a minute. No permit yet? You can still sign up.
          </p>
        </div>
        <ButtonLink href="/vendors#register">Register my kitchen</ButtonLink>
      </section>
    </div>
  );
}
