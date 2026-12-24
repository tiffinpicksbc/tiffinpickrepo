import { type DemoKitchen, formatCad, perMealCents } from "./kitchens";

// The sample checkout on /demo (founder, 2026-12-24: "select and then pay and then sample receipt"). Nothing here is
// stored or charged: every number comes from the made-up kitchen.

/** What a sample kitchen charges to deliver each meal. Real kitchens set their own. */
export const DEMO_DELIVERY_FEE_CENTS = 150;

export type DemoChoice = { key: string; name: string; meals: number; priceCents: number; note: string };

/** The trial meal, then each plan, keyed "trial", "0", "1"… for the URL. */
export function demoChoices(k: DemoKitchen): DemoChoice[] {
  return [
    {
      key: "trial",
      name: "Trial meal",
      meals: 1,
      priceCents: k.trialPriceCents,
      note: "One tiffin, no commitment",
    },
    ...k.plans.map((p, i) => ({
      key: String(i),
      name: p.name,
      meals: p.meals,
      priceCents: p.priceCents,
      note: `${formatCad(perMealCents(p))} per meal`,
    })),
  ];
}

/** Today's date in Vancouver, YYYY-MM-DD. */
const vancouverDate = (now: Date) => now.toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

/**
 * The next `count` days the kitchen delivers on, starting two days out so the "order by the day before" time has
 * always passed for none of them. Sample kitchens deliver "Mon–Fri" or "Mon–Sat".
 */
export function demoFirstDays(k: DemoKitchen, now: Date, count = 3): string[] {
  const lastWeekday = k.days.endsWith("Sat") ? 6 : 5;
  const day = new Date(`${vancouverDate(now)}T12:00:00Z`);
  const out: string[] = [];
  day.setUTCDate(day.getUTCDate() + 2);
  while (out.length < count) {
    const wd = day.getUTCDay();
    if (wd >= 1 && wd <= lastWeekday) out.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

/** The sample order, shaped like a real one so the real receipt and email code can print it. */
export function demoOrder(k: DemoKitchen, c: DemoChoice, now: Date) {
  const delivery = DEMO_DELIVERY_FEE_CENTS * c.meals;
  return {
    code: "TP-DEMO",
    kitchen_name: k.name,
    plan_name: c.name,
    meals: c.meals,
    subtotal_cents: c.priceCents,
    delivery_fee_cents: delivery,
    tax_cents: 0,
    total_cents: c.priceCents + delivery,
    refunded_cents: 0,
    paid_at: now.toISOString(),
    created_at: now.toISOString(),
  };
}
