import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResolveFinding } from "@/components/admin/reconciliation-forms";
import { FINDING_LABELS, type FindingKind } from "@/lib/marketplace/reconcile";
import { formatCents } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Stripe check" };

export default function ReconciliationPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Reconciliation />
    </Suspense>
  );
}

const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

async function Reconciliation() {
  const { supabase } = await requireAdmin();
  const [{ data: open }, { data: checked }, { data: runs }] = await Promise.all([
    supabase
      .from("reconciliation_findings")
      .select(
        "id, run_on, kind, subject, vendor_id, order_id, expected_cents, actual_cents, vendors(business_name)",
      )
      .is("resolved_at", null)
      .order("created_at"),
    supabase
      .from("reconciliation_findings")
      .select("id, run_on, kind, subject, resolution_note, vendors(business_name)")
      .not("resolved_at", "is", null)
      .order("resolved_at", { ascending: false })
      .limit(50),
    supabase
      .from("job_runs")
      .select("run_on, status, result, error")
      .eq("job", "stripe-reconcile")
      .order("run_on", { ascending: false })
      .limit(1),
  ]);
  const last = runs?.[0];
  const result = (last?.result ?? {}) as Record<string, number>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Stripe check</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Every morning we compare Stripe with our books: each kitchen&apos;s Stripe balance against its
          ledger, and every payment and refund of the last 3 days against its order. It only reads Stripe.
          Anything that differs shows here for you to check.
        </p>
        <p className="mt-2 text-sm" role="status">
          {last
            ? last.status === "succeeded"
              ? `Last check ${day(last.run_on)}: ${result.kitchens_checked ?? 0} kitchens and ${result.charges_checked ?? 0} payments, ${result.findings ?? 0} differences.`
              : `Last check ${day(last.run_on)} did not finish: ${last.error ?? last.status}.`
            : "No check has run yet. It starts once Stripe is set up on the site."}
        </p>
      </div>

      <section aria-labelledby="open-heading" className="space-y-3">
        <h2 id="open-heading" className="text-xl font-bold">
          To check
        </h2>
        {(open ?? []).length === 0 ? (
          <p className="text-muted">Nothing to check. Stripe and our books agree.</p>
        ) : (
          <ul className="space-y-4">
            {(open ?? []).map((f) => (
              <li key={f.id} className="rounded-2xl border border-line p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-bold">{FINDING_LABELS[f.kind as FindingKind] ?? f.kind}</h3>
                  <span className="text-muted">{day(f.run_on)}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                  <dt className="text-muted">Our books</dt>
                  <dd>{formatCents(f.expected_cents)}</dd>
                  <dt className="text-muted">Stripe</dt>
                  <dd>{formatCents(f.actual_cents)}</dd>
                  {f.vendor_id && (
                    <>
                      <dt className="text-muted">Kitchen</dt>
                      <dd>
                        <Link href={`/admin/kitchens/${f.vendor_id}`} className="underline">
                          {f.vendors?.business_name ?? "Kitchen"}
                        </Link>
                      </dd>
                    </>
                  )}
                  {f.kind !== "kitchen_balance" && (
                    <>
                      <dt className="text-muted">Stripe payment</dt>
                      <dd className="font-mono text-xs break-all">{f.subject}</dd>
                    </>
                  )}
                </dl>
                <div className="mt-4">
                  <ResolveFinding findingId={f.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="checked-heading" className="space-y-3">
        <h2 id="checked-heading" className="text-xl font-bold">
          Checked
        </h2>
        {(checked ?? []).length === 0 ? (
          <p className="text-muted">Nothing checked yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {(checked ?? []).map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span>
                  <span className="font-semibold">{FINDING_LABELS[f.kind as FindingKind] ?? f.kind}</span>
                  <span className="text-muted">
                    {" "}
                    · {f.vendors?.business_name ?? f.subject} · {day(f.run_on)}
                  </span>
                </span>
                <span className="text-muted">{f.resolution_note}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
