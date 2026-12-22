import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { shortCityLabel } from "@/lib/constants/cities";
import { metricsSchema, percent, RANGES, rangeDays } from "@/lib/marketplace/metrics";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { formatCents } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Metrics" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function MetricsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Metrics searchParams={searchParams} />
    </Suspense>
  );
}

const minusDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

async function Metrics({ searchParams }: { searchParams: SearchParams }) {
  const days = rangeDays((await searchParams).days);
  const { supabase } = await requireAdmin();
  const to = todayInVancouver();
  const from = minusDays(to, days - 1);
  const [{ data: raw }, { data: health }, { data: cities }] = await Promise.all([
    supabase.rpc("admin_metrics", { p_from: from, p_to: to }),
    supabase.rpc("kitchen_health", { p_from: from, p_to: to }),
    supabase.rpc("city_coverage"),
  ]);
  const parsed = metricsSchema.safeParse(raw);
  const m = parsed.success ? parsed.data : null;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Metrics</h1>
          <p className="mt-1 text-muted">
            Last {days} days, by Vancouver date. &quot;On time&quot; means the kitchen marked the meal
            delivered before its window ended.
          </p>
        </div>
        <nav aria-label="Range" className="flex gap-2">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/metrics?days=${r}`}
              aria-current={r === days ? "page" : undefined}
              className={cn(
                "rounded-xl border px-3 py-2 text-sm font-semibold",
                r === days ? "border-brand bg-brand text-white" : "border-line hover:border-ink",
              )}
            >
              {r} days
            </Link>
          ))}
        </nav>
      </div>

      {m ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Orders", String(m.orders)],
            ["Customers", String(m.customers)],
            ["Sales", formatCents(m.sales_cents)],
            ["Commission", formatCents(m.commission_cents)],
            ["Refunded", formatCents(m.refunded_cents)],
            ["Meals delivered", String(m.meals_delivered)],
            ["On time", percent(m.meals_on_time, m.meals_delivered)],
            ["Meals failed", String(m.meals_failed)],
            ["Problems reported", String(m.issues)],
            ["Problems open now", String(m.issues_open)],
            ["Kitchens listed now", String(m.kitchens_listed)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-line p-4">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-danger">The metrics could not be loaded. Try again.</p>
      )}

      <section aria-labelledby="health-heading" className="space-y-3">
        <h2 id="health-heading" className="text-xl font-bold">
          Kitchen health
        </h2>
        <p className="text-sm text-muted">
          Approved kitchens. Refunds are money taken back from the kitchen for refunds it caused; ratings are
          all-time.
        </p>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="health-heading"
          className="overflow-x-auto rounded-2xl border border-line"
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["Kitchen", "Orders", "Delivered", "On time", "Failed", "Refunds", "Problems", "Rating"].map(
                  (h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(health ?? []).map((k) => (
                <tr key={k.vendor_id}>
                  <th scope="row" className="px-3 py-2 font-semibold">
                    <Link href={`/admin/kitchens/${k.vendor_id}`} className="underline">
                      {k.business_name}
                    </Link>
                    {!k.listed && <span className="font-normal text-muted"> (not listed)</span>}
                  </th>
                  <td className="px-3 py-2 tabular-nums">{k.orders}</td>
                  <td className="px-3 py-2 tabular-nums">{k.meals_delivered}</td>
                  <td className="px-3 py-2 tabular-nums">{percent(k.meals_on_time, k.meals_delivered)}</td>
                  <td
                    className={cn(
                      "px-3 py-2 tabular-nums",
                      k.meals_failed > 0 && "font-semibold text-danger",
                    )}
                  >
                    {k.meals_failed}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatCents(k.refunds_cents)}</td>
                  <td className="px-3 py-2 tabular-nums">{k.complaints}</td>
                  <td className="px-3 py-2 tabular-nums">
                    {k.rating === null ? "–" : `${Number(k.rating).toFixed(1)} (${k.reviews})`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="coverage-heading" className="space-y-3">
        <h2 id="coverage-heading" className="text-xl font-bold">
          Demand and kitchen coverage
        </h2>
        <p className="text-sm text-muted">
          Customers on the waitlist in each city, against listed kitchens that deliver there. Cities with
          demand and no kitchens are where to recruit next.
        </p>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="coverage-heading"
          className="overflow-x-auto rounded-2xl border border-line"
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface">
              <tr>
                {["City", "Waiting", "Kitchens", "Ordering", "Orders, 30 days"].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(cities ?? []).map((c) => (
                <tr key={c.city}>
                  <th scope="row" className="px-3 py-2 font-semibold">
                    {shortCityLabel(c.city)}
                  </th>
                  <td className="px-3 py-2 tabular-nums">{c.waiting}</td>
                  <td
                    className={cn(
                      "px-3 py-2 tabular-nums",
                      c.waiting > 0 && c.kitchens === 0 && "font-semibold text-danger",
                    )}
                  >
                    {c.kitchens}
                  </td>
                  <td className="px-3 py-2">{c.orders_open ? "Open" : "Not yet"}</td>
                  <td className="px-3 py-2 tabular-nums">{c.orders_30_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
