import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PayoutDecision } from "@/components/admin/payout-forms";
import { formatCents } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Payouts" };

export default function PayoutsPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Payouts />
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

const STATUS: Record<string, string> = { paid: "Paid", failed: "Returned by the bank", skipped: "Skipped" };

async function Payouts() {
  const { supabase } = await requireAdmin();
  const [{ data: drafts }, { data: history }] = await Promise.all([
    supabase
      .from("payouts")
      .select(
        "id, vendor_id, run_on, balance_cents, held_cents, reserve_cents, amount_cents, vendors(business_name)",
      )
      .eq("status", "draft")
      .order("run_on"),
    supabase
      .from("payouts")
      .select("id, vendor_id, run_on, status, amount_cents, note, failure_code, vendors(business_name)")
      .neq("status", "draft")
      .order("run_on", { ascending: false })
      .limit(100),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Payouts</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Each morning, kitchens whose payout day it is get a draft: what they hold in Stripe for delivered
          meals, less money held for meals not delivered yet and the new-kitchen reserve. Check it, then
          approve or skip.
        </p>
      </div>

      <section aria-labelledby="drafts-heading" className="space-y-3">
        <h2 id="drafts-heading" className="text-xl font-bold">
          To check
        </h2>
        {(drafts ?? []).length === 0 ? (
          <p className="text-muted">Nothing to check.</p>
        ) : (
          <ul className="space-y-4">
            {(drafts ?? []).map((p) => (
              <li key={p.id} className="rounded-2xl border border-line p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/admin/kitchens/${p.vendor_id}`} className="text-lg font-bold underline">
                    {p.vendors?.business_name}
                  </Link>
                  <span className="text-muted">{day(p.run_on)}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                  <dt className="text-muted">In Stripe</dt>
                  <dd>{formatCents(p.balance_cents)}</dd>
                  <dt className="text-muted">Held for meals to come</dt>
                  <dd>−{formatCents(p.held_cents)}</dd>
                  <dt className="text-muted">Reserve</dt>
                  <dd>−{formatCents(p.reserve_cents)}</dd>
                  <dt className="font-semibold">To pay</dt>
                  <dd className="font-semibold">{formatCents(p.amount_cents)}</dd>
                </dl>
                <div className="mt-4">
                  <PayoutDecision payoutId={p.id} amount={formatCents(p.amount_cents)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-heading" className="space-y-3">
        <h2 id="history-heading" className="text-xl font-bold">
          History
        </h2>
        {(history ?? []).length === 0 ? (
          <p className="text-muted">No payouts yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {(history ?? []).map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span>
                  <span className="font-semibold">{p.vendors?.business_name}</span>
                  <span className="text-muted"> · {day(p.run_on)}</span>
                </span>
                <span className={p.status === "failed" ? "text-danger" : ""}>
                  {STATUS[p.status]} {formatCents(p.amount_cents)}
                  {p.note && <span className="text-muted"> · {p.note}</span>}
                  {p.failure_code && <span className="text-muted"> · {p.failure_code}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
