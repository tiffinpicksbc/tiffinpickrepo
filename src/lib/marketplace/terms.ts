import { z } from "zod";

// Commission and payout terms. Rates are stored in basis points (1500 = 15%) so money maths stays in integers.

export const MAX_COMMISSION_BPS = 5000;

export const PAYOUT_FREQUENCIES = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every two weeks" },
  { value: "monthly", label: "Monthly" },
] as const;
export type PayoutFrequency = (typeof PAYOUT_FREQUENCIES)[number]["value"];

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** 1500 → "15%", 1250 → "12.5%". */
export function formatBps(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** "12.5" → 1250. Accepts at most two decimals; returns null for anything else. */
export function percentToBps(input: string): number | null {
  const text = input.trim().replace(/%$/, "").trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return null;
  const bps = Math.round(Number(text) * 100);
  return bps <= MAX_COMMISSION_BPS ? bps : null;
}

/** "Weekly on Monday", "Monthly (first Monday)". */
export function describePayouts(frequency: PayoutFrequency, weekday: number): string {
  const day = WEEKDAYS[weekday - 1] ?? "Monday";
  if (frequency === "monthly") return `Monthly, first ${day}`;
  if (frequency === "biweekly") return `Every two weeks on ${day}`;
  return `Weekly on ${day}`;
}

/** Commission on an amount, rounded to the nearest cent. */
export function commissionCents(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10000);
}

const commission = z.string().transform((v, ctx) => {
  const bps = percentToBps(v);
  if (bps === null) {
    ctx.addIssue({ code: "custom", message: "Enter a percentage from 0 to 50, like 15 or 12.5." });
    return z.NEVER;
  }
  return bps;
});
const frequency = z.enum(["weekly", "biweekly", "monthly"], { message: "Pick how often to pay out." });
const weekday = z.coerce.number().int().min(1, "Pick a weekday.").max(7, "Pick a weekday.");

export const platformTermsSchema = z.object({
  commission,
  payoutFrequency: frequency,
  payoutWeekday: weekday,
});

/** Per-kitchen terms. Blank or "default" fields fall back to the platform default (stored as null). */
export const kitchenTermsSchema = z.object({
  vendorId: z.uuid(),
  commission: z.union([z.literal("").transform(() => null), commission]),
  payoutFrequency: z.union([z.literal("default").transform(() => null), frequency]),
  payoutWeekday: z.union([z.literal("default").transform(() => null), weekday]),
  note: z
    .string()
    .trim()
    .max(300, "Keep the note under 300 characters.")
    .transform((v) => v || null),
});
