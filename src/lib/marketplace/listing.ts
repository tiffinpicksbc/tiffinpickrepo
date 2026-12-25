import { z } from "zod";
import type { Database } from "@/lib/database.types";

// Live kitchens as customers see them (milestone 3). Rows come from the database's live_kitchens() and
// live_kitchen(slug) functions, which return listed kitchens only.

type Row = Database["public"]["Functions"]["live_kitchens"]["Returns"][number];
/** The generated type cannot know which columns are nullable: a kitchen may have no "about" or no trial. */
export type LiveKitchen = Omit<Row, "about" | "trial_price_cents"> & {
  about: string | null;
  trial_price_cents: number | null;
};

export const LIVE_SORTS = [
  { value: "per_meal", label: "Price per meal" },
  { value: "trial", label: "Trial price" },
  { value: "name", label: "Name" },
] as const;
export type LiveSort = (typeof LIVE_SORTS)[number]["value"];

/** The price range filter moves a dollar at a time (founder: a two-handle range, #14). */
export const PRICE_STEP_CENTS = 100;

/** The cheapest and dearest per-meal price among these kitchens, in whole dollars (cents), for the range's ends. */
export function priceBounds(kitchens: readonly Pick<LiveKitchen, "lowest_per_meal_cents">[]) {
  if (kitchens.length === 0) return { low: 0, high: 0 };
  const prices = kitchens.map((k) => k.lowest_per_meal_cents);
  return {
    low: Math.floor(Math.min(...prices) / PRICE_STEP_CENTS) * PRICE_STEP_CENTS,
    high: Math.ceil(Math.max(...prices) / PRICE_STEP_CENTS) * PRICE_STEP_CENTS,
  };
}

/**
 * A `min` or `max` price from the address, in cents: whole dollars only. At or beyond the range's end it filters
 * nothing, so it is dropped (the form always sends both handles).
 */
export function priceParam(
  value: string | undefined,
  bounds: { low: number; high: number },
  end: "min" | "max",
): number | undefined {
  if (!value || !/^\d{1,6}$/.test(value)) return undefined;
  const cents = Number(value);
  if (cents % PRICE_STEP_CENTS !== 0) return undefined;
  if (end === "min" && cents <= bounds.low) return undefined;
  if (end === "max" && cents >= bounds.high) return undefined;
  return cents;
}

export const dollars = (cents: number) => `$${Math.round(cents / 100)}`;

export type LiveFilters = {
  city?: string;
  /** Every diet asked for must be cooked (a household wanting veg and non-veg needs both). */
  diets?: readonly string[];
  /** Hide kitchens whose dishes contain or may contain any of these. */
  avoid?: readonly string[];
  minPerMealCents?: number;
  maxPerMealCents?: number;
  /** ISO weekday (1 = Monday) the kitchen must deliver on. */
  weekday?: number;
  trialOnly?: boolean;
  /** Meal styles: a kitchen matches if any of its plans has any style asked for. */
  styles?: readonly string[];
};

export function filterKitchens(kitchens: readonly LiveKitchen[], f: LiveFilters): LiveKitchen[] {
  return kitchens.filter(
    (k) =>
      (!f.city || k.cities.includes(f.city)) &&
      (f.diets ?? []).every((d) => k.diets.includes(d)) &&
      !(f.avoid ?? []).some((a) => k.allergens_contains.includes(a) || k.allergens_may_contain.includes(a)) &&
      (!f.minPerMealCents || k.lowest_per_meal_cents >= f.minPerMealCents) &&
      (!f.maxPerMealCents || k.lowest_per_meal_cents <= f.maxPerMealCents) &&
      (!f.weekday || k.weekdays.includes(f.weekday)) &&
      (!f.trialOnly || k.trial_price_cents !== null) &&
      (!(f.styles ?? []).length || (f.styles ?? []).some((s) => k.styles.includes(s))),
  );
}

export function sortKitchens(kitchens: readonly LiveKitchen[], sort: string): LiveKitchen[] {
  const byName = (a: LiveKitchen, b: LiveKitchen) => a.business_name.localeCompare(b.business_name);
  if (sort === "name") return [...kitchens].sort(byName);
  if (sort === "trial") {
    // Kitchens without a trial go last.
    const trial = (k: LiveKitchen) => k.trial_price_cents ?? Number.MAX_SAFE_INTEGER;
    return [...kitchens].sort((a, b) => trial(a) - trial(b) || byName(a, b));
  }
  return [...kitchens].sort((a, b) => a.lowest_per_meal_cents - b.lowest_per_meal_cents || byName(a, b));
}

/** Up to three listed kitchens from a compare link (`k=a,b,c` or repeated `k`), in order, without repeats. */
export function pickForCompare(kitchens: readonly LiveKitchen[], param: string | string[] | undefined) {
  const slugs = (Array.isArray(param) ? param : [param ?? ""])
    .flatMap((p) => p.split(","))
    .map((s) => s.trim());
  const picked: LiveKitchen[] = [];
  for (const slug of slugs) {
    const kitchen = kitchens.find((k) => k.slug === slug);
    if (kitchen && !picked.includes(kitchen)) picked.push(kitchen);
    if (picked.length === 3) break;
  }
  return picked;
}

const day = z.object({ weekday: z.number().int().min(1).max(7), start: z.string(), end: z.string() });

export const kitchenPageSchema = z.object({
  slug: z.string(),
  business_name: z.string(),
  is_test: z.boolean().optional().default(false),
  base_city: z.string(),
  about: z.string().nullable(),
  permit_checked_on: z.string(),
  delivery_fee_cents: z.number().int(),
  min_order_cents: z.number().int(),
  charges_gst: z.boolean().optional().default(false),
  gst_rate_bps: z.number().int().nullable().optional(),
  cities: z.array(z.string()),
  days: z.array(day),
  closed: z.array(z.object({ date: z.string(), reason: z.string().nullable() })),
  plans: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["trial", "weekly", "monthly"]),
      name: z.string(),
      what_is_in_a_meal: z.string(),
      meals: z.number().int(),
      price_cents: z.number().int(),
      styles: z.array(z.string()).default([]),
      protein_grams: z.number().int().nullable().default(null),
    }),
  ),
  dishes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      diets: z.array(z.string()),
      contains: z.array(z.string()),
      may_contain: z.array(z.string()),
    }),
  ),
  menu: z.array(z.object({ date: z.string(), dishes: z.array(z.string()) })),
});
export type KitchenPage = z.infer<typeof kitchenPageSchema>;

/** "Mon–Fri", "Mon, Wed, Fri", "Mon–Wed, Sat". */
export function weekdaysLabel(weekdays: readonly number[]): string {
  const short = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const sorted = [...new Set(weekdays)].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const d of sorted) {
    const last = runs.at(-1);
    if (last && d === last.at(-1)! + 1) last.push(d);
    else runs.push([d]);
  }
  return runs
    .flatMap((r) =>
      r.length >= 3 ? [`${short[r[0] - 1]}–${short[r.at(-1)! - 1]}`] : r.map((d) => short[d - 1]),
    )
    .join(", ");
}

/** "11:30" → "11:30 am", "13:30" → "1:30 pm". */
export function clockLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** The usual delivery window, or "Varies by day" when days differ. */
export function windowLabel(days: readonly { start: string; end: string }[]): string {
  if (days.length === 0) return "";
  const first = `${clockLabel(days[0].start)}–${clockLabel(days[0].end)}`;
  return days.every((d) => d.start === days[0].start && d.end === days[0].end) ? first : "Varies by day";
}

/** "A", "A and B", "A, B and C". */
export function andList(items: readonly string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * Ordering opens city by city (`open_cities()`); browsing shows kitchens everywhere. Returns the cities, among
 * those a kitchen delivers to, where ordering is not open yet.
 */
export function citiesOpeningSoon(cities: readonly string[], openCities: readonly string[]): string[] {
  return cities.filter((c) => !openCities.includes(c));
}

/**
 * Whether a kitchen card says "Ordering opens soon": when no city is picked, and the kitchen delivers to no city
 * where ordering is open. (With a city picked, the results say it once for that city instead.)
 */
export function cardOpensSoon(cities: readonly string[], openCities: readonly string[], pickedCity?: string) {
  return !pickedCity && citiesOpeningSoon(cities, openCities).length === cities.length;
}

export const kitchenHref = (slug: string) => `/kitchens/${slug}`;
export const liveCompareHref = (slugs: readonly string[]) =>
  slugs.length ? `/kitchens/compare?k=${slugs.join(",")}` : "/kitchens/compare";
