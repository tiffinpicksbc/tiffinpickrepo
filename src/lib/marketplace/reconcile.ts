// Daily Stripe reconciliation: pure comparisons between Stripe and our books (see 20270113000000_stripe_reconciliation).

export type FindingKind = "kitchen_balance" | "charge_not_recorded" | "refund_total";

export type Finding = {
  kind: FindingKind;
  subject: string;
  vendorId: string | null;
  orderId: string | null;
  /** What our books say, in cents. */
  expected: number;
  /** What Stripe says, in cents. */
  actual: number;
};

export const FINDING_LABELS: Record<FindingKind, string> = {
  kitchen_balance: "Kitchen's Stripe balance differs from its ledger",
  charge_not_recorded: "Payment on Stripe missing from our books",
  refund_total: "Refunded amount differs from Stripe",
};

type Amounts = { amount: number; currency: string }[];

/** A Stripe balance in CAD cents: available plus pending (money on its way to the kitchen's balance). */
export function cadBalance(balance: { available: Amounts; pending: Amounts }): number {
  return [...balance.available, ...balance.pending]
    .filter((a) => a.currency.toLowerCase() === "cad")
    .reduce((sum, a) => sum + a.amount, 0);
}

/**
 * Kitchens whose Stripe balance differs from their ledger by more than the rounding allowance (1 cent per refund:
 * Stripe rounds a refund's proportional transfer reversal and commission refund separately).
 */
export function compareKitchens(
  ledger: { vendor_id: string; balance_cents: number; rounding_allowance_cents?: number }[],
  stripeBalances: Map<string, number>,
): Finding[] {
  return ledger.flatMap((k) => {
    const actual = stripeBalances.get(k.vendor_id);
    if (actual === undefined) return [];
    if (Math.abs(actual - Number(k.balance_cents)) <= Number(k.rounding_allowance_cents ?? 0)) return [];
    return [
      {
        kind: "kitchen_balance" as const,
        subject: k.vendor_id,
        vendorId: k.vendor_id,
        orderId: null,
        expected: Number(k.balance_cents),
        actual,
      },
    ];
  });
}

export type StripeCharge = {
  id: string;
  amount: number;
  amount_refunded: number;
  /** Ours when it pays a kitchen (destination charge) or names an order. */
  ours: boolean;
};
export type BooksForCharge = {
  charge_id: string;
  order_id: string | null;
  vendor_id: string | null;
  recorded: boolean;
  refunded_cents: number | null;
};

export function compareCharges(charges: StripeCharge[], books: BooksForCharge[]): Finding[] {
  const byCharge = new Map(books.map((b) => [b.charge_id, b]));
  const findings: Finding[] = [];
  for (const c of charges) {
    if (!c.ours) continue;
    const b = byCharge.get(c.id);
    if (!b?.order_id || !b.recorded) {
      findings.push({
        kind: "charge_not_recorded",
        subject: c.id,
        vendorId: b?.vendor_id ?? null,
        orderId: b?.order_id ?? null,
        expected: 0,
        actual: c.amount,
      });
      continue;
    }
    if ((b.refunded_cents ?? 0) !== c.amount_refunded) {
      findings.push({
        kind: "refund_total",
        subject: c.id,
        vendorId: b.vendor_id,
        orderId: b.order_id,
        expected: b.refunded_cents ?? 0,
        actual: c.amount_refunded,
      });
    }
  }
  return findings;
}
