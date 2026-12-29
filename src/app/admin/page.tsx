import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { customersInAreas, toCityValue } from "@/lib/admin/demand";
import { CAMPUSES } from "@/lib/constants/campuses";
import { shortCityLabel } from "@/lib/constants/cities";
import { DIETS, labelFor, PERMIT_STATUSES } from "@/lib/constants/options";
import { signOut } from "@/server/actions/admin-auth";
import { requireAdmin } from "@/server/admin/auth";

export default function AdminPage() {
  return (
    <Suspense fallback={<p>Loading dashboard…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { supabase, user } = await requireAdmin();

  const [customers, consented, kitchens, byCity, byCampus, byDiet, kitchenRows, outside] = await Promise.all([
    supabase.from("waitlist_students").select("*", { count: "exact", head: true }).is("deleted_at", null),
    supabase
      .from("waitlist_students")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("consent_email", true),
    supabase.from("waitlist_vendors").select("*", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("student_demand_by_city").select("city, students").order("students", { ascending: false }),
    supabase
      .from("student_demand_by_campus")
      .select("campus, students")
      .order("students", { ascending: false }),
    supabase.from("student_demand_by_diet").select("diet, students").order("students", { ascending: false }),
    supabase
      .from("waitlist_vendors")
      .select("id, business_name, contact_name, city, delivery_areas, permit_status, created_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    // Towns outside the cities we serve (city search, founder 2026-12-29): where people ask from.
    supabase
      .from("waitlist_students")
      .select("town")
      .is("deleted_at", null)
      .is("city", null)
      .not("town", "is", null)
      .limit(5000),
  ]);

  const cities = (byCity.data ?? [])
    .filter((r) => r.city)
    .map((r) => ({ city: r.city ?? "", students: r.students ?? 0 }));
  const areaLabel = (area: string) => {
    const city = toCityValue(area);
    return city ? shortCityLabel(city) : area;
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Waitlist demand</h1>
          <p className="text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href="/admin/export/students"
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark"
          >
            Export customers CSV
          </a>
          <a
            href="/admin/export/vendors"
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark"
          >
            Export kitchens CSV
          </a>
          <form action={signOut}>
            <Button variant="secondary" type="submit" className="min-h-11">
              Sign out
            </Button>
          </form>
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat label="Customers on waitlist" value={customers.count ?? 0} />
        <Stat label="Customers who agreed to email" value={consented.count ?? 0} />
        <Stat label="Interested kitchens" value={kitchens.count ?? 0} />
      </dl>

      <div className="grid gap-6 md:grid-cols-2">
        <CountTable
          title="Customers by city"
          rows={cities.map((r) => [shortCityLabel(r.city), r.students] as [string, number])}
        />
        <CountTable
          title="Students by campus"
          rows={(byCampus.data ?? []).map((r) => [labelFor(CAMPUSES, r.campus ?? ""), r.students ?? 0])}
        />
        <CountTable
          title="Towns outside our cities"
          rows={townCounts((outside.data ?? []).map((r) => r.town ?? ""))}
        />
        <CountTable
          title="Customers by diet"
          rows={(byDiet.data ?? []).map((r) => [labelFor(DIETS, r.diet ?? ""), r.students ?? 0])}
        />
      </div>

      <section aria-labelledby="vendors-heading" className="space-y-3">
        <h2 id="vendors-heading" className="text-xl font-bold">
          Kitchen interest and demand in their cities
        </h2>
        <p className="text-sm text-muted">
          &ldquo;Customers in their cities&rdquo; counts waitlisted customers in the cities each kitchen
          delivers to. Permit status is self-reported and has not been checked.
        </p>
        {/* Focusable so keyboard users can scroll the table on narrow screens. */}
        <div
          role="region"
          aria-labelledby="vendors-heading"
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-line bg-surface"
        >
          <table className="w-full text-left text-sm">
            <thead className="bg-cream">
              <tr>
                <th scope="col" className="p-3">
                  Kitchen
                </th>
                <th scope="col" className="p-3">
                  Contact
                </th>
                <th scope="col" className="p-3">
                  Delivers to
                </th>
                <th scope="col" className="p-3">
                  Permit (self-reported)
                </th>
                <th scope="col" className="p-3 text-right">
                  Customers in their cities
                </th>
              </tr>
            </thead>
            <tbody>
              {(kitchenRows.data ?? []).map((k) => (
                <tr key={k.id} className="border-t border-line">
                  <td className="p-3 font-semibold">{k.business_name ?? "—"}</td>
                  <td className="p-3">{k.contact_name}</td>
                  <td className="p-3">{k.delivery_areas.map(areaLabel).join(", ")}</td>
                  <td className="p-3">{labelFor(PERMIT_STATUSES, k.permit_status)}</td>
                  <td className="p-3 text-right font-bold">{customersInAreas(k.delivery_areas, cities)}</td>
                </tr>
              ))}
              {!kitchenRows.data?.length && (
                <tr>
                  <td colSpan={5} className="p-3 text-muted">
                    No kitchen sign-ups yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-3xl font-bold tracking-tight">{value}</dd>
    </div>
  );
}

function CountTable({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No data yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">Group</th>
              <th scope="col">People</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, n]) => (
              <tr key={label}>
                <td className="w-2/5 py-1 pr-3">{label}</td>
                <td className="py-1">
                  <div className="flex items-center gap-2">
                    <div
                      aria-hidden="true"
                      className="h-2.5 rounded-full bg-brand"
                      style={{ width: `${(n / max) * 100}%` }}
                    />
                    <span className="font-semibold tabular-nums">{n}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Sign-ups per town, most first; the same town typed in different case counts once, under its first spelling. */
function townCounts(towns: readonly string[]): [string, number][] {
  const counts = new Map<string, [string, number]>();
  for (const t of towns) {
    const key = t.trim().toLowerCase();
    if (!key) continue;
    const row = counts.get(key) ?? [t.trim(), 0];
    row[1] += 1;
    counts.set(key, row);
  }
  return [...counts.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
