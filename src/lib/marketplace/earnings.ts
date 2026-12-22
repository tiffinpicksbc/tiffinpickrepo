/** How each ledger entry reads to a kitchen on its earnings page. Amounts are from the kitchen's side. */
export const LEDGER_LABELS: Record<string, string> = {
  charge: "Customer paid",
  application_fee: "Tiffin Picks commission",
  refund: "Refund to the customer",
  application_fee_refund: "Commission returned with a refund",
  transfer_reversal: "Taken back",
  dispute: "Chargeback opened (record only)",
  dispute_fee: "Stripe dispute fee (record only)",
  adjustment: "Paid to you by Tiffin Picks",
  payout: "Payout to your bank",
};

/** Kinds that move money in the kitchen's Stripe balance (disputes are records until an admin decides). */
export const BALANCE_KINDS = new Set([
  "charge",
  "application_fee",
  "refund",
  "application_fee_refund",
  "transfer_reversal",
  "adjustment",
  "payout",
]);

export const ledgerLabel = (kind: string, amount: number) =>
  kind === "payout" && amount > 0 ? "Payout returned by your bank" : (LEDGER_LABELS[kind] ?? kind);

/** "every Monday", "every second Monday", "on the first Monday of each month"-style wording. */
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function scheduleLabel(frequency: string, weekday: number): string {
  const day = WEEKDAYS[weekday - 1] ?? "Monday";
  if (frequency === "biweekly") return `every second ${day}`;
  if (frequency === "monthly") return `once a month, on a ${day}`;
  return `every ${day}`;
}
