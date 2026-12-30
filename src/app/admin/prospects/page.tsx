import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AddProspectLink } from "@/components/admin/add-prospect-link";
import { CheckAllProspects } from "@/components/admin/check-all-prospects";
import { FindMoreProspects } from "@/components/admin/find-more-prospects";
import { MailingAddressForm } from "@/components/admin/mailing-address-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import {
  NO_EMAIL,
  PROSPECT_STATUS_LABEL,
  PROSPECT_STATUSES,
  type ProspectStatus,
} from "@/lib/prospects/status";
import {
  CHECK_ALL_BATCH,
  CONTACT_FILTERS,
  contactEmail,
  isContactFilter,
  matchesContact,
} from "@/lib/prospects/contact";
import { requireAdmin } from "@/server/admin/auth";
import { applyProspectCheck, checkProspect, setProspectStatus } from "@/server/actions/admin-prospects";
import { serviceCities } from "@/server/cities";

export const metadata: Metadata = { title: "Prospects" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ProspectsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Prospects searchParams={searchParams} />
    </Suspense>
  );
}

type Found = { title?: string; phone?: string; email?: string; serves?: string[]; error?: string };

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

async function Prospects({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const city = typeof params.city === "string" ? params.city : "";
  const contact = isContactFilter(params.contact) ? params.contact : "";
  const [{ data }, cities, { data: settings }, { data: lastSearch }] = await Promise.all([
    supabase
      .from("kitchen_prospects")
      .select(
        "id, name, kind, base_city, serves, areas_note, website, instagram, phone, email, cuisine, price_note, source_url, checked_on, status, notes, latest_check, latest_check_at, found_by, last_emailed_at",
      )
      .order("name"),
    serviceCities(),
    supabase.from("platform_settings").select("business_mailing_address").maybeSingle(),
    supabase
      .from("prospect_searches")
      .select("searched_at")
      .order("searched_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const label = new Map(cities.map((c) => [c.value, c.short]));
  const all = data ?? [];
  const inCity = city ? all.filter((p) => p.serves.includes(city) || p.base_city === city) : all;
  const shown = contact ? inCity.filter((p) => matchesContact(p, contact)) : inCity;
  const contactCounts = CONTACT_FILTERS.map(
    (f) => [f, inCity.filter((p) => matchesContact(p, f.value)).length] as const,
  );
  // Filter links keep the other filter.
  const href = (next: { city?: string; contact?: string }) => {
    const q = new URLSearchParams();
    const c = next.city ?? city;
    const k = next.contact ?? contact;
    if (c) q.set("city", c);
    if (k) q.set("contact", k);
    const query = q.toString();
    return query ? `/admin/prospects?${query}` : "/admin/prospects";
  };
  const byStatus = PROSPECT_STATUSES.map(
    (s) => [s, all.filter((p) => p.status === s).length] as const,
  ).filter(([, n]) => n > 0);
  const cityCounts = cities
    .map((c) => [c, all.filter((p) => p.serves.includes(c.value)).length] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Prospects</h1>
        <p className="mt-1 max-w-3xl text-muted">
          Tiffin services and restaurants with tiffin plans that we found in public sources, to invite. They
          have not joined and nobody has checked their permits, so they are never shown by name on the site;
          customers only see how many deliver to their city. City only, no street addresses. Every change is
          logged.
        </p>
        <p className="mt-2 text-sm font-semibold">
          {all.length} found. {byStatus.map(([s, n]) => `${PROSPECT_STATUS_LABEL[s]}: ${n}`).join(". ")}.
        </p>
      </div>

      <section
        aria-labelledby="link-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="link-heading" className="text-xl font-bold">
          Add from a link
        </h2>
        <p className="mt-1 mb-4 max-w-2xl text-sm text-muted">
          Free: search in your own browser, paste a tiffin business&apos;s link, and we fill in what its
          website says (name, phone, email, cities).
        </p>
        <AddProspectLink cities={cities.map(({ value, short }) => ({ value, short }))} />
      </section>

      <section
        aria-labelledby="find-heading"
        className="grid gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:grid-cols-2"
      >
        <div>
          <h2 id="find-heading" className="text-xl font-bold">
            Find more
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Automatic, with a Brave Search API key (its free monthly credit covers this; we stop at 400
            searches a month so it never costs anything). Searches the web for tiffin services in the three
            cities searched longest ago, opens each new business website and adds the ones that offer tiffin
            in BC (directories and social media are skipped). Press again for the next cities.
            {lastSearch ? ` Last search: ${day(lastSearch.searched_at)}.` : ""}
          </p>
          <FindMoreProspects />
        </div>
        <div>
          <h2 className="text-xl font-bold">Check all websites</h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Reads every prospect&apos;s own website, its home page and contact page, {CHECK_ALL_BATCH} at a
            time until the whole list is done (a minute or two; keep this page open). A missing phone or email
            is filled in; a different one waits for you under &quot;Use these&quot;. Social media and delivery
            apps are skipped, so check those by hand.
          </p>
          <CheckAllProspects />
        </div>
        <div id="emails">
          <h2 className="text-xl font-bold">Emails</h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Invitations go from hello@tiffinpicks.ca with a template you can edit, and end with this address
            and a link to stop emails.
          </p>
          <MailingAddressForm address={settings?.business_mailing_address ?? null} />
        </div>
      </section>

      <nav aria-label="Filter by city" className="flex flex-wrap gap-2 text-sm">
        <Link
          href={href({ city: "" })}
          aria-current={city ? undefined : "page"}
          className={`rounded-lg border px-3 py-1.5 ${city ? "border-line" : "border-ink font-semibold"}`}
        >
          All cities
        </Link>
        {cityCounts.map(([c, n]) => (
          <Link
            key={c.value}
            href={href({ city: c.value })}
            aria-current={city === c.value ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 ${city === c.value ? "border-ink font-semibold" : "border-line"}`}
          >
            {c.short} ({n})
          </Link>
        ))}
      </nav>

      <nav aria-label="Filter by contact" className="flex flex-wrap gap-2 text-sm">
        <Link
          href={href({ contact: "" })}
          aria-current={contact ? undefined : "page"}
          className={`rounded-lg border px-3 py-1.5 ${contact ? "border-line" : "border-ink font-semibold"}`}
        >
          Any contact
        </Link>
        {contactCounts.map(([f, n]) => (
          <Link
            key={f.value}
            href={href({ contact: f.value })}
            aria-current={contact === f.value ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 ${contact === f.value ? "border-ink font-semibold" : "border-line"}`}
          >
            {f.label} ({n})
          </Link>
        ))}
      </nav>
      <p className="text-sm text-muted">
        Showing {shown.length} of {all.length}. Email and phone count when they are saved, found by
        &ldquo;Check for updates&rdquo; or written in the notes.
      </p>

      <ul className="space-y-4">
        {shown.map((p) => {
          const found = p.latest_check as Found | null;
          const newCities = (found?.serves ?? []).filter((c) => !p.serves.includes(c));
          const writeTo = contactEmail(p);
          return (
            <li key={p.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-bold">{p.name}</h2>
                <span className="text-sm text-muted">
                  {p.kind === "restaurant" ? "Restaurant with tiffin plans" : "Tiffin service"}
                  {p.base_city ? `, ${label.get(p.base_city) ?? p.base_city}` : ""}
                </span>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[9rem_1fr]">
                <dt className="text-muted">Delivers to</dt>
                <dd>
                  {p.serves.map((c) => label.get(c) ?? c).join(", ") || "Not stated"}
                  {p.areas_note ? ` (${p.areas_note})` : ""}
                </dd>
                {p.cuisine && (
                  <>
                    <dt className="text-muted">Food</dt>
                    <dd>{p.cuisine}</dd>
                  </>
                )}
                {p.price_note && (
                  <>
                    <dt className="text-muted">Prices</dt>
                    <dd>{p.price_note}</dd>
                  </>
                )}
                <dt className="text-muted">Contact</dt>
                <dd className="flex flex-wrap gap-x-4 gap-y-1">
                  {p.website && (
                    <a href={p.website} target="_blank" rel="noopener noreferrer" className="underline">
                      Website
                    </a>
                  )}
                  {p.instagram && (
                    <a
                      href={`https://www.instagram.com/${p.instagram}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      Instagram @{p.instagram}
                    </a>
                  )}
                  {p.phone && (
                    <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className="underline">
                      {p.phone}
                    </a>
                  )}
                  {writeTo && (
                    <a href={`mailto:${writeTo.email}`} className="underline">
                      {writeTo.email}
                      {writeTo.from === "saved" ? "" : ` (from the ${writeTo.from}, not saved yet)`}
                    </a>
                  )}
                  {!p.website && !p.instagram && !p.phone && !writeTo && <span>None found yet</span>}
                </dd>
                <dt className="text-muted">Source</dt>
                <dd>
                  <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="underline">
                    {new URL(p.source_url).hostname.replace(/^www\./, "")}
                  </a>
                  , checked {day(p.checked_on)}
                  {p.found_by === "search"
                    ? " (added by Find more: check it really is a tiffin service)"
                    : ""}
                </dd>
                {p.last_emailed_at && (
                  <>
                    <dt className="text-muted">Emailed</dt>
                    <dd>{day(p.last_emailed_at)}</dd>
                  </>
                )}
              </dl>

              {found && (
                <div className="mt-4 rounded-xl bg-brand-soft p-4 text-sm" role="status">
                  <p className="font-semibold">
                    Checked their website {found && p.latest_check_at ? day(p.latest_check_at) : ""}
                  </p>
                  {found.error ? (
                    <p className="mt-1">{found.error}</p>
                  ) : (
                    <>
                      <ul className="mt-1 space-y-0.5">
                        <li>
                          Phone: {found.phone ?? "none found"}
                          {found.phone && found.phone !== p.phone ? " (new)" : ""}
                        </li>
                        <li>
                          Email: {found.email ?? "none found"}
                          {found.email && found.email !== p.email ? " (new)" : ""}
                        </li>
                        <li>
                          Cities named on the page:{" "}
                          {(found.serves ?? []).map((c) => label.get(c) ?? c).join(", ") || "none"}
                          {newCities.length > 0
                            ? ` (new: ${newCities.map((c) => label.get(c) ?? c).join(", ")})`
                            : ""}
                        </li>
                      </ul>
                      <form action={applyProspectCheck} className="mt-3">
                        <input type="hidden" name="id" value={p.id} />
                        <Button type="submit" variant="secondary">
                          Use these<span className="sr-only"> for {p.name}</span>
                        </Button>
                      </form>
                    </>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-end gap-3">
                <form action={setProspectStatus} className="flex flex-1 flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={p.id} />
                  <label className="text-sm">
                    <span className="mb-1 block font-semibold">Status</span>
                    <Select name="status" defaultValue={p.status}>
                      {PROSPECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {PROSPECT_STATUS_LABEL[s as ProspectStatus]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="min-w-56 flex-1 text-sm">
                    <span className="mb-1 block font-semibold">Notes</span>
                    <Textarea name="notes" rows={1} maxLength={1000} defaultValue={p.notes ?? ""} />
                  </label>
                  <Button type="submit">
                    Save<span className="sr-only"> {p.name}</span>
                  </Button>
                </form>
                <form action={checkProspect}>
                  <input type="hidden" name="id" value={p.id} />
                  <Button type="submit" variant="secondary">
                    Check for updates<span className="sr-only"> on {p.name}</span>
                  </Button>
                </form>
                {!NO_EMAIL.includes(p.status as ProspectStatus) && (
                  <ButtonLink href={`/admin/prospects/${p.id}/email`} variant="secondary">
                    Email<span className="sr-only"> {p.name}</span>
                  </ButtonLink>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
