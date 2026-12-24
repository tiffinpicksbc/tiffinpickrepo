import type { Metadata } from "next";
import { Suspense } from "react";
import { AddCommunityForm, FindCommunities } from "@/components/admin/community-forms";
import { Button } from "@/components/ui/button";
import {
  COMMUNITY_KINDS,
  COMMUNITY_STATUSES,
  communitySearchLinks,
  SEARCH_PLACES,
} from "@/lib/communities/discover";
import { labelFor } from "@/lib/constants/options";
import { requireAdmin } from "@/server/admin/auth";
import { setCommunityStatus } from "@/server/actions/admin-communities";
import { serviceCities } from "@/server/cities";

export const metadata: Metadata = { title: "Communities" };

type SearchParams = Promise<{ status?: string }>;

export default function CommunitiesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Communities searchParams={searchParams} />
    </Suspense>
  );
}

const card = "rounded-2xl border border-line bg-surface p-5 sm:p-6";

async function Communities({ searchParams }: { searchParams: SearchParams }) {
  const { status } = await searchParams;
  const filter = COMMUNITY_STATUSES.find((s) => s.value === status)?.value;
  const { supabase } = await requireAdmin();
  let query = supabase
    .from("customer_communities")
    .select("id, name, kind, link, city, campus, status, notes, found_by")
    .order("created_at", { ascending: false });
  if (filter) query = query.eq("status", filter);
  const [{ data }, cities] = await Promise.all([query, serviceCities()]);
  const rows = data ?? [];
  const cityLabel = new Map(cities.map((c) => [c.value, c.short]));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Communities</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Where customers gather: student groups, campus clubs, Facebook and housing groups. Contact the
          admins or post there yourself. Groups only, never individual people: privacy law and anti-spam law
          don&apos;t let us collect people&apos;s details or email them without their consent.
        </p>
      </div>

      <section aria-labelledby="add-community" className={card}>
        <h2 id="add-community" className="mb-2 text-xl font-bold">
          Add a group
        </h2>
        <p className="mb-4 text-muted">
          Free: search in your own browser, then paste a group&apos;s link here.
        </p>
        <details className="mb-5">
          <summary className="cursor-pointer font-semibold">Search links for each campus</summary>
          <ul className="mt-3 space-y-3">
            {SEARCH_PLACES.map((p) => (
              <li key={p.key}>
                <span className="font-semibold">{p.label}:</span>{" "}
                {communitySearchLinks(p.label).map((l, i) => (
                  <span key={l.href}>
                    {i > 0 && ", "}
                    <a href={l.href} target="_blank" rel="noreferrer" className="text-brand underline">
                      {l.query}
                    </a>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </details>
        <AddCommunityForm cities={cities.map(({ value, short }) => ({ value, short }))} />
      </section>

      <section aria-labelledby="find-communities" className={card}>
        <h2 id="find-communities" className="mb-2 text-xl font-bold">
          Find more
        </h2>
        <p className="mb-4 text-muted">
          Searches three campuses at a time for groups. It stays within the free monthly search allowance it
          shares with Find more on Prospects, then stops until next month.
        </p>
        <FindCommunities />
      </section>

      <section aria-labelledby="community-list" className={card}>
        <h2 id="community-list" className="mb-4 text-xl font-bold">
          Groups ({rows.length})
        </h2>
        <nav aria-label="Filter groups" className="mb-4 flex flex-wrap gap-3 text-sm">
          <a
            href="/admin/communities"
            aria-current={!filter ? "page" : undefined}
            className="underline aria-[current]:font-bold"
          >
            All
          </a>
          {COMMUNITY_STATUSES.map((s) => (
            <a
              key={s.value}
              href={`/admin/communities?status=${s.value}`}
              aria-current={filter === s.value ? "page" : undefined}
              className="underline aria-[current]:font-bold"
            >
              {s.label}
            </a>
          ))}
        </nav>
        {rows.length === 0 ? (
          <p className="text-muted">No groups yet. Add one above.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.id} className="space-y-3 py-4">
                <div>
                  <h3 className="font-semibold">
                    <a href={c.link} target="_blank" rel="noreferrer" className="underline">
                      {c.name}
                    </a>
                  </h3>
                  <p className="text-sm text-muted">
                    {labelFor(COMMUNITY_KINDS, c.kind)}
                    {c.campus && `, ${c.campus}`}
                    {c.city && !c.campus && `, ${cityLabel.get(c.city) ?? c.city}`}
                    {c.found_by === "search" && ", found by search"}
                  </p>
                </div>
                <form action={setCommunityStatus} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={c.id} />
                  <label className="text-sm">
                    <span className="block font-semibold">Status</span>
                    <select
                      name="status"
                      defaultValue={c.status}
                      className="mt-1 min-h-10 rounded-lg border border-line bg-surface px-2"
                      aria-label={`Status of ${c.name}`}
                    >
                      {COMMUNITY_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-48 flex-1 text-sm">
                    <span className="block font-semibold">Notes</span>
                    <input
                      name="notes"
                      defaultValue={c.notes ?? ""}
                      maxLength={1000}
                      className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface px-2"
                      aria-label={`Notes on ${c.name}`}
                    />
                  </label>
                  <Button type="submit" variant="secondary">
                    Save
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
