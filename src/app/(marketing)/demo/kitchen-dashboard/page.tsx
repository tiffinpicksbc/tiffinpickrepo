import type { Metadata } from "next";
import { DemoNotice, DemoSwitcher, SampleBadge } from "@/components/demo/demo-chrome";
import { ButtonLink } from "@/components/ui/button";
import { shortCityLabel } from "@/lib/constants/cities";
import { DEMO_DELIVERIES, DEMO_WAITLIST_NEARBY, DEMO_WEEK_MENU } from "@/lib/demo/dashboard";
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
  const byCity = new Map<string, typeof DEMO_DELIVERIES>();
  for (const d of DEMO_DELIVERIES) byCity.set(d.city, [...(byCity.get(d.city) ?? []), d]);
  const veg = DEMO_DELIVERIES.filter((d) => d.meal === "Veg").length;

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-10">
      <div className="space-y-4">
        <DemoSwitcher current="kitchen" />
        <h1 className="text-4xl leading-tight font-extrabold tracking-tight">What your kitchen will see</h1>
        <p className="max-w-2xl text-lg text-muted">
          You cook and deliver. Tiffin Picks brings you customers, takes orders and payments, and gives you
          one simple list of who to deliver to each day.
        </p>
        <DemoNotice />
      </div>

      <section aria-labelledby="onboarding-heading">
        <h2 id="onboarding-heading" className="text-2xl font-extrabold">
          Joining takes four steps
        </h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {onboarding.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-line bg-surface p-5">
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-turmeric font-extrabold"
              >
                {i + 1}
              </span>
              <h3 className="mt-3 font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        {/* TODO(compliance): confirm permit requirements with Fraser Health and Vancouver Coastal Health. */}
      </section>

      <section aria-labelledby="dashboard-heading" className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="dashboard-heading" className="text-2xl font-extrabold">
            Your dashboard once you are live
          </h2>
          <SampleBadge />
        </div>
        <p className="text-muted">
          Shown for <strong className="text-ink">{kitchen.name}</strong>, a made-up kitchen in{" "}
          {shortCityLabel(kitchen.city)}.
        </p>

        <dl className="grid gap-4 sm:grid-cols-3">
          <Stat label="Meals to deliver tomorrow" value={String(DEMO_DELIVERIES.length)} />
          <Stat label="Veg / non-veg" value={`${veg} / ${DEMO_DELIVERIES.length - veg}`} />
          <Stat label="People on the waitlist in your cities" value={String(DEMO_WAITLIST_NEARBY)} />
        </dl>

        <section aria-labelledby="deliveries-heading" className="space-y-3">
          <h3 id="deliveries-heading" className="text-xl font-bold">
            Tomorrow&apos;s deliveries, by city
          </h3>
          <p className="text-sm text-muted">
            Order cut-off is {kitchen.orderBy}. You deliver these yourself, in whatever order suits you.
          </p>
          <div
            role="region"
            aria-labelledby="deliveries-heading"
            tabIndex={0}
            className="overflow-x-auto rounded-2xl border border-line bg-surface"
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-cream">
                <tr>
                  <th scope="col" className="p-3">
                    Customer
                  </th>
                  <th scope="col" className="p-3">
                    Area
                  </th>
                  <th scope="col" className="p-3">
                    Meal
                  </th>
                  <th scope="col" className="p-3">
                    Plan
                  </th>
                  <th scope="col" className="p-3">
                    Note
                  </th>
                </tr>
              </thead>
              {[...byCity].map(([city, rows]) => (
                <tbody key={city}>
                  <tr className="border-t border-line bg-turmeric-soft">
                    <th scope="colgroup" colSpan={5} className="p-3">
                      {shortCityLabel(city)} · {rows.length} {rows.length === 1 ? "meal" : "meals"}
                    </th>
                  </tr>
                  {rows.map((d) => (
                    <tr key={d.customer} className="border-t border-line">
                      <td className="p-3 font-semibold">{d.customer}</td>
                      <td className="p-3">{d.area}</td>
                      <td className="p-3">{d.meal}</td>
                      <td className="p-3">{d.plan}</td>
                      <td className="p-3">{d.note ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section aria-labelledby="menu-heading" className="rounded-2xl border border-line bg-surface p-5">
            <h3 id="menu-heading" className="text-xl font-bold">
              This week&apos;s menu
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              {DEMO_WEEK_MENU.map((m) => (
                <div key={m.day} className="flex gap-3">
                  <dt className="w-10 shrink-0 font-bold">{m.day}</dt>
                  <dd>{m.dishes}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">Change it any time before the order cut-off.</p>
          </section>

          <section aria-labelledby="prices-heading" className="rounded-2xl border border-line bg-surface p-5">
            <h3 id="prices-heading" className="text-xl font-bold">
              Your plans and prices
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex justify-between gap-3">
                <span>Trial meal</span>
                <span className="font-bold">{formatCad(kitchen.trialPriceCents)}</span>
              </li>
              {kitchen.plans.map((p) => (
                <li key={p.name} className="flex justify-between gap-3">
                  <span>{p.name}</span>
                  <span className="font-bold">
                    {formatCad(p.priceCents)}{" "}
                    <span className="font-normal text-muted">({formatCad(perMealCents(p))}/meal)</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              You set your prices. Customers pay online when they order, and Tiffin Picks pays you out.
            </p>
          </section>
        </div>
      </section>

      <section className="rounded-3xl bg-ink p-6 text-cream sm:p-8">
        <h2 className="text-2xl font-extrabold">Run a tiffin kitchen?</h2>
        <p className="mt-2 text-cream/85">
          Register your interest in under a minute. No permit yet? You can still sign up.
        </p>
        <ButtonLink href="/vendors#register" className="mt-4">
          Register my kitchen
        </ButtonLink>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-extrabold">{value}</dd>
    </div>
  );
}
