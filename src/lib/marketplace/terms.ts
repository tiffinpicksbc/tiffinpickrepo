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

/** A whole number in a range, from a text field. */
const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, message)
    .transform(Number)
    .refine((n) => n >= min && n <= max, message);

const blankIsNull = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal("").transform(() => null), schema]);

const reserve = z.string().transform((v, ctx) => {
  const bps = percentToBps(v);
  if (bps === null) {
    ctx.addIssue({ code: "custom", message: "Enter a percentage from 0 to 50, like 10." });
    return z.NEVER;
  }
  return bps;
});
const newKitchenDays = wholeNumber(0, 365, "Enter a number of days from 0 to 365.");
const firstPayoutDelay = wholeNumber(0, 60, "Enter a number of days from 0 to 60.");

export const platformTermsSchema = z.object({
  commission,
  payoutFrequency: frequency,
  payoutWeekday: weekday,
  reserve,
  newKitchenDays,
  firstPayoutDelayDays: firstPayoutDelay,
  // Blank = no daily limit for new kitchens.
  orderLimit: blankIsNull(
    wholeNumber(1, 1000, "Enter a limit from 1 to 1000, or leave it blank for no limit."),
  ),
});

/**
 * Commission by who found the customer (founder, 2026-12-25), on /admin/terms. The first rate is the default commission
 * above; ranges match the database checks on platform_settings.
 */
export const commissionModelSchema = z.object({
  foundIntroMonths: wholeNumber(0, 24, "Enter 0 to 24 months."),
  foundLater: commission,
  own: commission,
  linkDays: wholeNumber(1, 90, "Enter 1 to 90 days."),
  claimDays: wholeNumber(0, 60, "Enter 0 to 60 days."),
  ownWelcomeCredit: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter $0 to $50.")
    .transform((v) => Math.round(Number(v) * 100))
    .refine((c) => c <= 5000, "Enter $0 to $50."),
});

/** Order rules on /admin/terms; ranges match the database checks on platform_settings. */
export const orderRulesSchema = z.object({
  changeCutoffHours: wholeNumber(1, 72, "Enter 1 to 72 hours."),
  cateringMinDaysAhead: wholeNumber(1, 30, "Enter 1 to 30 days."),
  cateringCancelHours: wholeNumber(12, 336, "Enter 12 to 336 hours (14 days)."),
  leavingNoticeDays: wholeNumber(0, 60, "Enter 0 to 60 days."),
});

/** Per-kitchen terms. Blank or "default" fields fall back to the platform default (stored as null). */
export const kitchenTermsSchema = z.object({
  vendorId: z.uuid(),
  commission: z.union([z.literal("").transform(() => null), commission]),
  payoutFrequency: z.union([z.literal("default").transform(() => null), frequency]),
  payoutWeekday: z.union([z.literal("default").transform(() => null), weekday]),
  reserve: blankIsNull(reserve),
  newKitchenDays: blankIsNull(newKitchenDays),
  firstPayoutDelayDays: blankIsNull(firstPayoutDelay),
  // Blank = default; 0 = no limit for this kitchen.
  orderLimit: blankIsNull(
    wholeNumber(0, 1000, "Enter a limit from 0 to 1000 (0 means no limit), or leave it blank."),
  ),
  note: z
    .string()
    .trim()
    .max(300, "Keep the note under 300 characters.")
    .transform((v) => v || null),
});

export type Protections = {
  reserveBps: number;
  newKitchenDays: number;
  firstPayoutDelayDays: number;
  dailyOrderLimit: number | null;
};

/** Plain-language lines for the new-kitchen protections, as shown to admins and to the kitchen. */
export function describeProtections(p: Protections): string[] {
  const lines: string[] = [];
  if (p.newKitchenDays === 0) {
    lines.push("No new-kitchen period.");
  } else {
    lines.push(
      p.reserveBps === 0
        ? `No reserve held back during the first ${p.newKitchenDays} days.`
        : `${formatBps(p.reserveBps)} of each payout held back for the first ${p.newKitchenDays} days, then paid out.`,
    );
    lines.push(
      p.dailyOrderLimit === null
        ? `No daily order limit during the first ${p.newKitchenDays} days.`
        : `Up to ${p.dailyOrderLimit} orders per delivery day during the first ${p.newKitchenDays} days.`,
    );
  }
  lines.push(
    p.firstPayoutDelayDays === 0
      ? "First payout on the next payout day after the first delivery."
      : `First payout at least ${p.firstPayoutDelayDays} days after the first delivery.`,
  );
  return lines;
}
