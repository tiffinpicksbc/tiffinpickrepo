import { z } from "zod";

export const RANGES = [7, 30, 90] as const;

/** ?days= from the URL, limited to the offered ranges (30 by default). */
export const rangeDays = (value: unknown) => {
  const n = Number(value);
  return (RANGES as readonly number[]).includes(n) ? n : 30;
};

/** "92%" or "–" when there is nothing to divide by. */
export const percent = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–";

export const metricsSchema = z.object({
  orders: z.number(),
  customers: z.number(),
  sales_cents: z.number(),
  commission_cents: z.number(),
  refunded_cents: z.number(),
  meals_delivered: z.number(),
  meals_failed: z.number(),
  meals_on_time: z.number(),
  issues: z.number(),
  issues_open: z.number(),
  kitchens_listed: z.number(),
});
