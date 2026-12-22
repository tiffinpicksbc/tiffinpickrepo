import type { Metadata } from "next";
import { AllergenList } from "@/components/demo/allergens";
import { DemoNotice, DemoSwitcher, SampleBadge } from "@/components/demo/demo-chrome";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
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

const sidebar = ["Today", "Orders", "Menu", "Plans and prices", "Customers", "Payouts", "Settings"];

const planTone: Record<string, string> = {
  Trial: "bg-turmeric-soft text-[#7a5200]",
  Weekly: "bg-[#e8eefc] text-[#2f4fa8]",
  Monthly: "bg-brand-soft text-brand",
};

export default function KitchenDashboardDemo() {
  const byCity = new Map<string, typeof DEMO_DELIVERIES>();
  for (const d of DEMO_DELIVERIES) byCity.set(d.city, [...(byCity.get(d.city) ?? []), d]);
  const veg = DEMO_DELIVERIES.filter((d) => d.meal === "Veg").length;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-16">
      <DemoSwitcher current="kitchen" />
      <DemoNotice className="mt-4" />
      <div className="mt-6 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">What your kitchen will see</h1>
        <p className="mt-2 text-lg text-muted">
          You cook and deliver. Tiffin Picks brings you customers, takes orders and payments, and gives you
          one simple list of who to deliver to each day.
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

        <div className="grid bg-cream md:grid-cols-[200px_1fr]">
          <nav
            aria-label="Dashboard sections (sample)"
            className="hidden border-r border-line bg-surface p-3 md:block"
          >
            <ul className="space-y-0.5 text-sm">
              {sidebar.map((item, i) => (
                <li
                  key={item}
                  aria-current={i === 0 ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-2",
                    i === 0 ? "bg-brand-soft font-semibold text-brand" : "text-muted",
                  )}
                >
                  {item}
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-5 p-4 sm:p-6">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Meals to deliver tomorrow" value={String(DEMO_DELIVERIES.length)} />
              <Stat label="Veg / non-veg" value={`${veg} / ${DEMO_DELIVERIES.length - veg}`} />
              <Stat label="Order cut-off" value={kitchen.orderBy.replace(" the day before", "")} small />
              <Stat label="People on the waitlist in your cities" value={String(DEMO_WAITLIST_NEARBY)} />
            </dl>

            <section
              aria-labelledby="deliveries-heading"
              className="rounded-xl border border-line bg-surface"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
                <h3 id="deliveries-heading" className="font-semibold">
                  Tomorrow&apos;s deliveries, by city
                </h3>
                <p className="text-xs text-muted">You deliver these yourself, in whatever order suits you.</p>
              </div>
              <div
                role="region"
                aria-labelledby="deliveries-heading"
                tabIndex={0}
                className="overflow-x-auto"
              >
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs text-muted uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Area
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Meal
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Plan
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Note
                      </th>
                    </tr>
                  </thead>
                  {[...byCity].map(([city, rows]) => (
                    <tbody key={city}>
                      <tr className="border-t border-line bg-cream/60">
                        <th scope="colgroup" colSpan={5} className="px-4 py-2 text-xs font-semibold">
                          {shortCityLabel(city)} · {rows.length} {rows.length === 1 ? "meal" : "meals"}
                        </th>
                      </tr>
                      {rows.map((d) => (
                        <tr key={d.customer} className="border-t border-line">
                          <td className="px-4 py-3 font-medium">{d.customer}</td>
                          <td className="px-4 py-3 text-muted">{d.area}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "size-2 rounded-full",
                                  d.meal === "Veg" ? "bg-[#2f8a3e]" : "bg-[#b4441b]",
                                )}
                              />
                              {d.meal}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", planTone[d.plan])}
                            >
                              {d.plan}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted">{d.note ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
              <section
                aria-labelledby="menu-heading"
                className="rounded-xl border border-line bg-surface p-4"
              >
                <h3 id="menu-heading" className="font-semibold">
                  This week&apos;s menu
                </h3>
                <dl className="mt-3 divide-y divide-line text-sm">
                  {DEMO_WEEK_MENU.map((m) => (
                    <div key={m.day} className="flex gap-3 py-2">
                      <dt className="w-10 shrink-0 font-semibold">{m.day}</dt>
                      <dd className="text-muted">{m.dishes}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-xs text-muted">Change it any time before the order cut-off.</p>
                <div className="mt-3 rounded-lg bg-cream p-3 text-sm">
                  <p className="text-xs font-semibold text-muted uppercase">Allergens customers see</p>
                  <AllergenList allergens={kitchen.allergens} className="mt-1" />
                </div>
              </section>

              <section
                aria-labelledby="prices-heading"
                className="rounded-xl border border-line bg-surface p-4"
              >
                <h3 id="prices-heading" className="font-semibold">
                  Your plans and prices
                </h3>
                <ul className="mt-3 divide-y divide-line text-sm">
                  <li className="flex justify-between gap-3 py-2">
                    <span>Trial meal</span>
                    <span className="font-semibold">{formatCad(kitchen.trialPriceCents)}</span>
                  </li>
                  {kitchen.plans.map((p) => (
                    <li key={p.name} className="flex justify-between gap-3 py-2">
                      <span>{p.name}</span>
                      <span className="font-semibold">
                        {formatCad(p.priceCents)}{" "}
                        <span className="font-normal text-muted">({formatCad(perMealCents(p))}/meal)</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  You set your prices. Customers pay online when they order, and Tiffin Picks pays you out.
                </p>
              </section>
            </div>
          </div>
        </div>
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

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn("mt-1 font-bold", small ? "text-lg" : "text-2xl")}>{value}</dd>
    </div>
  );
}
