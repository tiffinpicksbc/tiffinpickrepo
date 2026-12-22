import "server-only";
import { logError } from "@/lib/log";
import {
  cadBalance,
  compareCharges,
  compareKitchens,
  type Finding,
  type StripeCharge,
} from "@/lib/marketplace/reconcile";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { stripe } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";

// The daily Stripe reconciliation. Reads Stripe only (balances and charges), never moves money. Each difference
// is stored once per day as a finding for admins (/admin/reconciliation) and logged as an error, so alerts fire.

type Db = ReturnType<typeof createServiceClient>;

/** Charges from the last 3 days, leaving out the last hour so webhooks have had time to arrive. */
const LOOKBACK_SECONDS = 3 * 24 * 3600;
const SETTLE_SECONDS = 3600;
const MAX_CHARGES = 2000;

async function kitchenFindings(db: Db): Promise<{ checked: number; findings: Finding[] }> {
  const { data: ledger, error } = await db.rpc("kitchen_ledger_balances");
  if (error) throw new Error(`kitchen_ledger_balances failed: ${error.code}`);
  const balances = new Map<string, number>();
  for (const k of ledger) {
    const balance = await stripe().balance.retrieve({}, { stripeAccount: k.stripe_account_id });
    balances.set(k.vendor_id, cadBalance(balance));
  }
  return { checked: ledger.length, findings: compareKitchens(ledger, balances) };
}

async function chargeFindings(db: Db, now: Date): Promise<{ checked: number; findings: Finding[] }> {
  const end = Math.floor(now.getTime() / 1000) - SETTLE_SECONDS;
  const charges: (StripeCharge & { paymentIntent: string })[] = [];
  for await (const c of stripe().charges.list({
    created: { gte: end - LOOKBACK_SECONDS, lte: end },
    limit: 100,
  })) {
    if (c.status !== "succeeded" || !c.paid || !c.payment_intent) continue;
    charges.push({
      id: c.id,
      amount: c.amount,
      amount_refunded: c.amount_refunded,
      ours: !!c.transfer_data?.destination || !!c.metadata?.order_id,
      paymentIntent: typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent.id,
    });
    if (charges.length >= MAX_CHARGES) break;
  }
  if (charges.length === 0) return { checked: 0, findings: [] };
  const { data: books, error } = await db.rpc("ledger_for_charges", {
    p_charges: charges.map((c) => c.id),
    p_payment_intents: charges.map((c) => c.paymentIntent),
  });
  if (error) throw new Error(`ledger_for_charges failed: ${error.code}`);
  return { checked: charges.length, findings: compareCharges(charges, books) };
}

export async function reconcileStripe(db: Db, now = new Date()) {
  const kitchens = await kitchenFindings(db);
  const charges = await chargeFindings(db, now);
  const findings = [...kitchens.findings, ...charges.findings];
  if (findings.length > 0) {
    const { error } = await db.from("reconciliation_findings").upsert(
      findings.map((f) => ({
        run_on: todayInVancouver(now),
        kind: f.kind,
        subject: f.subject,
        vendor_id: f.vendorId,
        order_id: f.orderId,
        expected_cents: f.expected,
        actual_cents: f.actual,
      })),
      { onConflict: "run_on,kind,subject", ignoreDuplicates: true },
    );
    if (error) throw new Error(`saving findings failed: ${error.code}`);
    logError("stripe.reconciliation_mismatch", {
      findings: findings.length,
      kinds: [...new Set(findings.map((f) => f.kind))].join(","),
    });
  }
  return { kitchens_checked: kitchens.checked, charges_checked: charges.checked, findings: findings.length };
}
