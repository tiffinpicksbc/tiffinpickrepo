import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { studentsInAreas, type CampusCount, type PrefixCount } from "@/lib/admin/demand";
import { CAMPUSES } from "@/lib/constants/campuses";
import { CUISINES, DIETS, labelFor, PERMIT_STATUSES } from "@/lib/constants/options";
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

  const [students, consented, vendors, byPrefix, byCampus, byDiet, byCuisine, vendorRows] = await Promise.all(
    [
      supabase.from("waitlist_students").select("*", { count: "exact", head: true }).is("deleted_at", null),
      supabase
        .from("waitlist_students")
        .select("*", { count: "exact", head: true })
        .is("deleted_at", null)
        .eq("consent_email", true),
      supabase.from("waitlist_vendors").select("*", { count: "exact", head: true }).is("deleted_at", null),
      supabase
        .from("student_demand_by_postal_prefix")
        .select("postal_prefix, students")
        .order("students", { ascending: false }),
      supabase
        .from("student_demand_by_campus")
        .select("campus, students")
        .order("students", { ascending: false }),
      supabase
        .from("student_demand_by_diet")
        .select("diet, students")
        .order("students", { ascending: false }),
      supabase
        .from("student_demand_by_cuisine")
        .select("cuisine, students")
        .order("students", { ascending: false }),
      supabase
        .from("waitlist_vendors")
        .select("id, business_name, contact_name, delivery_areas, permit_status, daily_capacity, created_at")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200),
    ],
  );

  const prefixes = (byPrefix.data ?? []) as PrefixCount[];
  const campuses = (byCampus.data ?? []) as CampusCount[];

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Waitlist demand</h1>
          <p className="text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="/admin/export/students" className="rounded-full bg-turmeric px-5 py-3 font-semibold">
            Export students CSV
          </a>
          <a href="/admin/export/vendors" className="rounded-full bg-turmeric px-5 py-3 font-semibold">
            Export vendors CSV
          </a>
          <form action={signOut}>
            <Button variant="secondary" type="submit" className="min-h-0 py-2.5">
              Sign out
            </Button>
          </form>
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat label="Students on waitlist" value={students.count ?? 0} />
        <Stat label="Students who agreed to email" value={consented.count ?? 0} />
        <Stat label="Interested vendors" value={vendors.count ?? 0} />
      </dl>

      <div className="grid gap-6 md:grid-cols-2">
        <CountTable
          title="Students by postal area"
          rows={prefixes.map((r) => [r.postal_prefix, r.students])}
        />
        <CountTable
          title="Students by campus"
          rows={campuses.map((r) => [labelFor(CAMPUSES, r.campus), r.students])}
        />
        <CountTable
          title="Students by diet"
          rows={(byDiet.data ?? []).map((r) => [labelFor(DIETS, r.diet ?? ""), r.students ?? 0])}
        />
        <CountTable
          title="Students by cuisine"
          rows={(byCuisine.data ?? []).map((r) => [labelFor(CUISINES, r.cuisine ?? ""), r.students ?? 0])}
        />
      </div>

      <section aria-labelledby="vendors-heading" className="space-y-3">
        <h2 id="vendors-heading" className="text-xl font-bold">
          Vendor interest and demand in their areas
        </h2>
        <p className="text-sm text-muted">
          &ldquo;Students in areas&rdquo; matches postal prefixes and campus cities, so treat it as an
          estimate. Permit status is self-reported and has not been checked.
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
                  Business
                </th>
                <th scope="col" className="p-3">
                  Contact
                </th>
                <th scope="col" className="p-3">
                  Delivery areas
                </th>
                <th scope="col" className="p-3">
                  Permit (self-reported)
                </th>
                <th scope="col" className="p-3 text-right">
                  Meals/day
                </th>
                <th scope="col" className="p-3 text-right">
                  Students in areas
                </th>
              </tr>
            </thead>
            <tbody>
              {(vendorRows.data ?? []).map((v) => (
                <tr key={v.id} className="border-t border-line">
                  <td className="p-3 font-semibold">{v.business_name}</td>
                  <td className="p-3">{v.contact_name}</td>
                  <td className="p-3">{v.delivery_areas.join(", ")}</td>
                  <td className="p-3">{labelFor(PERMIT_STATUSES, v.permit_status)}</td>
                  <td className="p-3 text-right">{v.daily_capacity ?? "—"}</td>
                  <td className="p-3 text-right font-bold">
                    {studentsInAreas(v.delivery_areas, prefixes, campuses)}
                  </td>
                </tr>
              ))}
              {!vendorRows.data?.length && (
                <tr>
                  <td colSpan={6} className="p-3 text-muted">
                    No vendor sign-ups yet.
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
      <dd className="mt-1 text-3xl font-extrabold">{value}</dd>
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
              <th scope="col">Students</th>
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
                      className="h-3 rounded-full bg-turmeric"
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
