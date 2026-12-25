import type { Metadata } from "next";
import { AdminKitchenReviews } from "@/components/admin/kitchen-reviews-admin";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KitchenListing } from "@/components/admin/kitchen-listing";
import { DocumentReviewForm, KitchenDecisionForm } from "@/components/admin/kitchen-review";
import { shortCityLabel } from "@/lib/constants/cities";
import { healthAuthorityOf } from "@/server/cities";
import { vendorStatusLabel } from "@/lib/marketplace/vendor-status";
import { documentKindLabel } from "@/lib/validation/kitchen";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/server/admin/auth";
import { cancelKitchenLeaving, setKitchenTest } from "@/server/actions/admin-kitchens";
import { shareRuleBook } from "@/server/actions/rule-book";

export const metadata: Metadata = { title: "Review kitchen" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function KitchenReviewPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const RULE_BOOK_NOTES: Record<string, string> = {
  shared: "Rule book shared. The owner has been emailed and can read it in their portal.",
  failed: "The rule book couldn't be shared just now. Please try again.",
};

async function Review({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { rulebook } = await searchParams;
  const ruleBookNote = typeof rulebook === "string" ? RULE_BOOK_NOTES[rulebook] : undefined;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: k }, { data: docs }, { data: owner }, { data: shared }, { data: sources }] =
    await Promise.all([
      supabase.from("vendors").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("vendor_documents")
        .select("*")
        .eq("vendor_id", id)
        .order("created_at", { ascending: false }),
      supabase.rpc("vendor_terms", { p_vendor: id }),
      supabase
        .from("kitchen_rule_book_shares")
        .select("version, shared_at")
        .eq("vendor_id", id)
        .order("shared_at", { ascending: false })
        .limit(1),
      supabase.from("customer_sources").select("source").eq("vendor_id", id),
    ]);
  const ownCustomers = (sources ?? []).filter((s) => s.source === "kitchen").length;
  const foundCustomers = (sources ?? []).length - ownCustomers;
  const lastShared = shared?.[0];
  if (!k) notFound();
  const documents = docs ?? [];
  const links = new Map<string, string>();
  for (const d of documents) {
    const { data } = await supabase.storage.from("vendor-documents").createSignedUrl(d.storage_path, 300);
    if (data) links.set(d.id, data.signedUrl);
  }
  const authority = await healthAuthorityOf(k.base_city);
  const terms = owner?.[0];

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/admin/kitchens" className="text-sm font-semibold text-brand underline">
        ← Kitchens
      </Link>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{k.business_name}</h1>
        <p className="mt-1 text-muted">
          {shortCityLabel(k.base_city)} · {k.phone} · {vendorStatusLabel(k.status)}
          {k.is_test && " · Test kitchen"}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href={`/admin/kitchens/${k.id}/contract`} className="font-semibold text-brand underline">
            Contract
          </Link>
          <form action={shareRuleBook}>
            <input type="hidden" name="vendorId" value={k.id} />
            <Button type="submit" variant="secondary">
              {lastShared ? "Share the rule book again" : "Share the rule book"}
            </Button>
          </form>
          <span className="text-sm text-muted">
            {lastShared
              ? `Rule book version ${lastShared.version} shared ${lastShared.shared_at.slice(0, 10)}.`
              : "Rule book not shared yet."}{" "}
            <Link href="/admin/rule-book" className="underline">
              Read it
            </Link>
          </span>
        </div>
        <p className="mt-2 text-sm text-muted">
          Customers: {ownCustomers} through the kitchen&apos;s own link, {foundCustomers} found by Tiffin
          Picks.
        </p>
        {ruleBookNote && (
          <p role="status" className="mt-2 rounded-xl bg-brand-soft p-3 text-sm">
            {ruleBookNote}
          </p>
        )}
        {k.leaving_on && (
          <p role="note" className="mt-2 rounded-xl border border-line p-3 text-sm">
            Leaving Tiffin Picks: last delivery day {k.leaving_on}, asked on{" "}
            {k.leaving_requested_at?.slice(0, 10)}.{k.leaving_reason && <> Reason: {k.leaving_reason}</>}
          </p>
        )}
        {k.leaving_on && (
          <form action={cancelKitchenLeaving} className="mt-2">
            <input type="hidden" name="vendorId" value={k.id} />
            <Button type="submit" variant="secondary">
              Undo leaving
            </Button>
            <p className="mt-1 text-sm text-muted">
              Lists the kitchen again and emails the owner. Meals already cancelled and refunded stay
              cancelled.
            </p>
          </form>
        )}
      </div>

      <form action={setKitchenTest} className="rounded-2xl border border-line bg-surface p-5 text-sm">
        <input type="hidden" name="vendorId" value={k.id} />
        <input type="hidden" name="test" value={k.is_test ? "false" : "true"} />
        <p>
          {k.is_test
            ? "Test kitchen: hidden from browse, compare, city pages and search engines. Its page works by its link."
            : "A real kitchen. Mark it as a test kitchen to try orders and catering without the public seeing it."}
        </p>
        <Button type="submit" variant="secondary" className="mt-3">
          {k.is_test ? "Make it a real kitchen" : "Mark as test kitchen"}
        </Button>
      </form>

      <dl className="grid gap-3 rounded-2xl border border-line bg-surface p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Health authority for this city</dt>
          <dd className="font-semibold">{authority?.name ?? "Unknown"}</dd>
        </div>
        <div>
          <dt className="text-muted">Agreement</dt>
          <dd className="font-semibold">
            {k.agreement_version
              ? `${k.agreement_version}, ${k.agreement_accepted_at?.slice(0, 10)}`
              : "Not accepted"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Permit checked</dt>
          <dd className="font-semibold">
            {k.permit_checked_at
              ? `${k.permit_checked_at.slice(0, 10)}, expires ${k.permit_expires_on}`
              : "Not yet"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Terms</dt>
          <dd className="font-semibold">
            {terms ? `${terms.commission_bps / 100}% commission` : "—"}{" "}
            <Link href={`/admin/terms/${k.id}`} className="font-normal text-brand underline">
              Edit
            </Link>
          </dd>
        </div>
        {k.about && (
          <div className="sm:col-span-2">
            <dt className="text-muted">About</dt>
            <dd>{k.about}</dd>
          </div>
        )}
      </dl>

      <section aria-labelledby="docs-heading" className="space-y-4">
        <h2 id="docs-heading" className="text-xl font-bold">
          Documents
        </h2>
        <p className="text-sm text-muted">
          Check the business name, the kitchen address, that it is a food service permit from{" "}
          {authority?.name ?? "the right health authority"}, and the expiry date. Links work for 5 minutes.
        </p>
        {documents.length === 0 && <p className="text-muted">No documents uploaded.</p>}
        {documents.map((d) => (
          <article key={d.id} className="rounded-2xl border border-line bg-surface p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{documentKindLabel(d.kind)}</h3>
                <p className="text-sm text-muted">
                  {d.file_name} · uploaded {d.created_at.slice(0, 10)}
                  {d.expires_on && <> · kitchen says it expires {d.expires_on}</>}
                </p>
              </div>
              <span className="flex items-center gap-3">
                <span className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold">
                  {d.status === "pending"
                    ? "Not reviewed"
                    : d.status === "accepted"
                      ? "Accepted"
                      : "Sent back"}
                </span>
                {links.get(d.id) && (
                  <a
                    href={links.get(d.id)}
                    target="_blank"
                    rel="noopener"
                    className="font-semibold text-brand underline"
                  >
                    Open<span className="sr-only"> {documentKindLabel(d.kind)}</span>
                  </a>
                )}
              </span>
            </div>
            <DocumentReviewForm documentId={d.id} kind={d.kind} expiresOn={d.expires_on} />
          </article>
        ))}
      </section>

      <KitchenListing supabase={supabase} kitchen={k} />

      <section
        aria-labelledby="decision-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="decision-heading" className="mb-1 text-xl font-bold">
          Decision
        </h2>
        <p className="mb-5 text-sm text-muted">
          Approving records that you checked the permit; the kitchen then shows &ldquo;Permit checked&rdquo;.
          It goes live once payouts are set up. Every decision is logged.
        </p>
        <KitchenDecisionForm vendorId={k.id} />
      </section>

      <AdminKitchenReviews supabase={supabase} vendorId={k.id} />
    </div>
  );
}
