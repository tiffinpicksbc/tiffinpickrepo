import type { Metadata } from "next";
import { Suspense } from "react";
import { CAMPUSES } from "@/lib/constants/campuses";
import { DIETS, labelFor } from "@/lib/constants/options";
import { requireAdmin } from "@/server/admin/auth";
import { serviceCities } from "@/server/cities";

export const metadata: Metadata = { title: "Customers" };

type SearchParams = Promise<{ city?: string }>;

export default function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}

const LIMIT = 200;
const joined = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

/** Everyone on the customer waitlist (founder, 2026-12-23: "why can't I see customers?"), newest first. */
async function Customers({ searchParams }: { searchParams: SearchParams }) {
  const { city } = await searchParams;
  const { supabase } = await requireAdmin();
  const cities = await serviceCities();
  const filter = cities.find((c) => c.value === city)?.value;
  let query = supabase
    .from("waitlist_students")
    .select("id, email, city, town, campus, diets, consent_email, created_at", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (filter) query = query.eq("city", filter);
  const { data, count } = await query;
  const rows = data ?? [];
  const cityLabel = new Map(cities.map((c) => [c.value, c.short]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Customers</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Everyone on the waitlist, newest first. Email only those who ticked &ldquo;email me&rdquo;: the
            others didn&apos;t agree to marketing emails.
          </p>
        </div>
        <a href="/admin/export/students" className="font-semibold text-brand underline">
          Export all as CSV
        </a>
      </div>

      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block font-semibold">City</span>
          <select
            name="city"
            defaultValue={filter ?? ""}
            className="mt-1 min-h-10 rounded-lg border border-line bg-surface px-2"
          >
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c.value} value={c.value}>
                {c.short}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-10 rounded-lg border border-line px-4 font-semibold">
          Show
        </button>
      </form>

      <p className="text-sm text-muted">
        {count ?? rows.length} {count === 1 ? "customer" : "customers"}
        {filter && ` in ${cityLabel.get(filter)}`}
        {(count ?? 0) > LIMIT && `, showing the newest ${LIMIT}`}
      </p>

      {rows.length === 0 ? (
        <p className="text-muted">No one on the waitlist yet.</p>
      ) : (
        <div
          className="overflow-x-auto rounded-2xl border border-line bg-surface"
          tabIndex={0}
          role="region"
          aria-label="Customers on the waitlist"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Customers on the waitlist</caption>
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className="p-3">
                  Email
                </th>
                <th scope="col" className="p-3">
                  City
                </th>
                <th scope="col" className="p-3">
                  Campus
                </th>
                <th scope="col" className="p-3">
                  Diet
                </th>
                <th scope="col" className="p-3">
                  Email OK
                </th>
                <th scope="col" className="p-3">
                  Joined
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3 break-all">{r.email}</td>
                  <td className="p-3">
                    {r.city
                      ? (cityLabel.get(r.city) ?? r.city)
                      : r.town
                        ? `${r.town} (outside our cities)`
                        : ""}
                  </td>
                  <td className="p-3">{r.campus ? labelFor(CAMPUSES, r.campus) : ""}</td>
                  <td className="p-3">{r.diets.map((d) => labelFor(DIETS, d)).join(", ")}</td>
                  <td className="p-3">{r.consent_email ? "Yes" : "No"}</td>
                  <td className="p-3 whitespace-nowrap">{joined(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
