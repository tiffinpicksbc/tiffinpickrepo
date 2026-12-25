import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { ledgerLabel, scheduleLabel } from "@/lib/marketplace/earnings";
import { formatCents } from "@/lib/validation/menu";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Earnings and payouts" };

export default function EarningsPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Earnings />
    </Suspense>
  );
}

const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: iso.length === 10 ? "UTC" : "America/Vancouver",
  });

const money = (cents: number) => (cents < 0 ? `−${formatCents(-cents)}` : formatCents(cents));

const PAYOUT_STATUS: Record<string, string> = {
  draft: "Being checked",
  paid: "Paid",
  failed: "Returned by your bank",
  skipped: "Held over to the next payout",
};

async function Earnings() {
  const { supabase, kitchen } = await requireMyKitchen();
  const [{ data: payable }, { data: terms }, { data: payouts }, { data: ledger }] = await Promise.all([
    supabase.rpc("kitchen_payable", { p_vendor: kitchen.id }),
    supabase.rpc("vendor_terms", { p_vendor: kitchen.id }),
    supabase
      .from("payouts")
      .select("id, run_on, status, amount_cents, note")
      .eq("vendor_id", kitchen.id)
      .order("run_on", { ascending: false })
      .limit(20),
    supabase
      .from("ledger_entries")
      .select("id, kind, amount_cents, note, created_at")
      .eq("vendor_id", kitchen.id)
      // A payment and its commission are written together with one timestamp; id keeps their order fixed.
      .order("created_at", { ascending: false })
      .order("id")
      .limit(100),
  ]);
  const p = payable?.[0];
  const t = terms?.[0];

  return (
    <KitchenSubpage
      title="Earnings and payouts"
      intro="You are paid in advance for each week's meals (Monday to Sunday), less our commission and any refunds you caused."
    >
      {p && (
        <Panel id="now-heading" title="Right now">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <dt className="text-muted">In your Stripe account</dt>
            <dd className="font-semibold">{money(p.balance_cents)}</dd>
            <dt className="text-muted">Held for meals in later weeks</dt>
            <dd>{money(-p.held_cents)}</dd>
            {p.reserve_cents > 0 && (
              <>
                <dt className="text-muted">
                  New-kitchen reserve{p.reserve_until && `, until ${day(p.reserve_until)}`}
                </dt>
                <dd>{money(-p.reserve_cents)}</dd>
              </>
            )}
            <dt className="font-semibold">Ready for your next payout</dt>
            <dd className="text-xl font-bold">{formatCents(p.payable_cents)}</dd>
          </dl>
          <p className="mt-4 text-sm text-muted">
            {t && `Payouts are ${scheduleLabel(t.payout_frequency, t.payout_weekday)}, after we check them. `}
            {p.first_payout_on
              ? `Your first payout can be from ${day(p.first_payout_on)}.`
              : "Your first payout comes after your first delivered meal."}{" "}
            A meal stops being held once its week starts. Meals marked not delivered stay held until you
            answer them on Problems.
          </p>
          {p.open_issues > 0 && (
            <p className="mt-3 rounded-xl bg-turmeric-soft p-3 text-sm">
              {p.open_issues === 1 ? "A problem is" : `${p.open_issues} problems are`} waiting for your
              answer. Your next payout waits until you answer.{" "}
              <Link href="/kitchen/problems" className="font-semibold underline">
                Answer problems
              </Link>
            </p>
          )}
        </Panel>
      )}

      <Panel id="payouts-heading" title="Payouts">
        {(payouts ?? []).length === 0 ? (
          <p className="text-muted">No payouts yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {(payouts ?? []).map((x) => (
              <li key={x.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span>{day(x.run_on)}</span>
                <span>
                  {PAYOUT_STATUS[x.status]}
                  {x.status !== "skipped" && ` · ${formatCents(x.amount_cents)}`}
                  {x.note && <span className="text-muted"> · {x.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="ledger-heading" title="Every payment, newest first">
        {(ledger ?? []).length === 0 ? (
          <p className="text-muted">Nothing yet. Payments show here once customers order.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {(ledger ?? []).map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {ledgerLabel(e.kind, e.amount_cents)}
                  {e.note && <span className="text-muted"> · {e.note}</span>}
                </span>
                <span className="tabular-nums">
                  {money(e.amount_cents)} <span className="text-muted">· {day(e.created_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}
