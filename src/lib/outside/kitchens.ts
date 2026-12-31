import { z } from "zod";
import type { CityOption } from "@/lib/constants/cities";
import { findCity, findPlace, placeKey } from "@/lib/geo/towns";

// Kitchens that are not on Tiffin Picks yet (founder, 2026-12-31: "We will show kitchens but show not on-boarded yet.
// And give option on screen for customer to ask the kitchen to onboard"). The list comes from Clever Puffin's Tiffin
// Finder, our sister site, which reads each kitchen's own website: https://cleverpuffin.ca/api/tiffin?list. We copy
// it once a day. These kitchens have not joined and nobody here checked their permits: never "permit checked",
// never an Order button, never photos or logos.

export const OUTSIDE_LIST_URL = "https://cleverpuffin.ca/api/tiffin?list&province=BC";
export const OUTSIDE_SOURCE = "Clever Puffin's Tiffin Finder";

const text = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max));

const listPlan = z.object({
  per: z.enum(["day", "week", "month"]).nullish(),
  name: text(80).nullish(),
  price: z.number().positive().max(10_000),
  currency: z.literal("CAD").nullish(),
  food: z.enum(["veg", "nonveg", "any"]).nullish(),
  box: text(160).nullish(),
  meals: z.number().int().positive().max(100).nullish(),
  days: z.number().int().positive().max(7).nullish(),
});

const listKitchen = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/),
  name: text(120).pipe(z.string().min(2)),
  town: text(60).nullish(),
  province: z.string().nullish(),
  phone: z.string().nullish(),
  page: z.string().nullish(),
  deliversTo: z.array(text(60)).max(60).nullish(),
  delivery: text(160).nullish(),
  note: text(300).nullish(),
  plans: z.array(z.unknown()).max(40).nullish(),
  checked: z.iso.date().nullish(),
});

export const outsideList = z.object({ kitchens: z.array(z.unknown()).max(2000) });

export type OutsidePlan = {
  name: string;
  per: "day" | "week" | "month" | null;
  price_cents: number;
  food: "veg" | "nonveg" | "any" | null;
  box: string | null;
  meals: number | null;
  days: number | null;
};

/** One row of `outside_kitchens`, as the sync writes it. */
export type OutsideRow = {
  id: string;
  name: string;
  town: string | null;
  city: string | null;
  serves: string[];
  towns: string[];
  delivers_to: string[];
  phone: string | null;
  website: string | null;
  delivery_note: string | null;
  note: string | null;
  plans: OutsidePlan[];
  checked_on: string | null;
};

// Names in the list that cover more than one of our cities, or that our place list spells another way.
const SEVERAL: Record<string, string[]> = {
  langley: ["langley_city", "langley_township"],
  "north vancouver": ["north_vancouver_city", "north_vancouver_district"],
};

/** Our city values a place name stands for: a city we list, a neighbourhood of one, or none. */
export function citiesFor(name: string, cities: readonly CityOption[]): string[] {
  const served = (v: string) => cities.some((c) => c.value === v);
  const several = SEVERAL[placeKey(name)];
  if (several) return several.filter(served);
  const city = findCity(name, cities);
  if (city) return [city.value];
  const place = findPlace(name);
  return place?.city && served(place.city) ? [place.city] : [];
}

/** A BC phone number as 604-555-0123, or null. */
export function tidyPhone(raw: string | null | undefined): string | null {
  const d = (raw ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : null;
}

/** Their own website, http(s) only, or null. */
export function tidyWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return /^https?:$/.test(url.protocol) && !url.username && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Clever Puffin's list as our rows: BC kitchens only, each read on its own (one bad entry is left out, not the whole
 * list), towns matched to our cities. `serves` is where they deliver among our cities (their base town counts when
 * they name no delivery towns); `towns` keeps every town name for people in towns outside our cities.
 */
export function outsideRows(
  list: unknown,
  cities: readonly CityOption[],
): { rows: OutsideRow[]; skipped: number } {
  const parsed = outsideList.safeParse(list);
  if (!parsed.success) throw new Error("The kitchen list isn't in the shape we expect.");
  const rows: OutsideRow[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const raw of parsed.data.kitchens) {
    const k = listKitchen.safeParse(raw);
    if (!k.success || (k.data.province && k.data.province !== "BC") || seen.has(k.data.id)) {
      skipped++;
      continue;
    }
    seen.add(k.data.id);
    const town = k.data.town || null;
    const deliversTo = [...new Set((k.data.deliversTo ?? []).filter(Boolean))];
    const named = deliversTo.length ? deliversTo : town ? [town] : [];
    const plans: OutsidePlan[] = (k.data.plans ?? []).flatMap((p) => {
      const plan = listPlan.safeParse(p);
      if (!plan.success) return [];
      const { per, name, price, food, box, meals, days } = plan.data;
      return [
        {
          name: name || "Plan",
          per: per ?? null,
          price_cents: Math.round(price * 100),
          food: food ?? null,
          box: box ?? null,
          meals: meals ?? null,
          days: days ?? null,
        },
      ];
    });
    rows.push({
      id: k.data.id,
      name: k.data.name,
      town,
      city: town ? (citiesFor(town, cities)[0] ?? null) : null,
      serves: [...new Set(named.flatMap((n) => citiesFor(n, cities)))].sort(),
      towns: [...new Set(named.map(placeKey).filter(Boolean))].sort(),
      delivers_to: deliversTo,
      phone: tidyPhone(k.data.phone),
      website: tidyWebsite(k.data.page),
      delivery_note: k.data.delivery || null,
      note: k.data.note || null,
      plans,
      checked_on: k.data.checked ?? null,
    });
  }
  return { rows, skipped };
}

const PER = { day: "a day", week: "a week", month: "a month" } as const;
const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** "Standard, 4 rotis: $205 a month (24 meals)". */
export function planLabel(p: OutsidePlan): string {
  const extra = [p.meals ? `${p.meals} meal${p.meals === 1 ? "" : "s"}` : null, p.box]
    .filter(Boolean)
    .join(", ");
  return `${p.name}: ${dollars(p.price_cents)}${p.per ? ` ${PER[p.per]}` : ""}${extra ? ` (${extra})` : ""}`;
}

/** The cheapest plan's price in words, e.g. "From $20 a day", or null without prices. */
export function fromPrice(plans: readonly OutsidePlan[]): string | null {
  const cheapest = [...plans].sort((a, b) => a.price_cents - b.price_cents)[0];
  return cheapest
    ? `From ${dollars(cheapest.price_cents)}${cheapest.per ? ` ${PER[cheapest.per]}` : ""}`
    : null;
}

/** Does this kitchen say it delivers where the customer is? A city of ours, or a town outside them by name. */
export function deliversHere(
  k: { serves: readonly string[]; towns: readonly string[] },
  where: { city?: string | null; town?: string | null },
): boolean {
  if (where.city) return k.serves.includes(where.city);
  return !!where.town && k.towns.includes(placeKey(where.town));
}

/** What changed in a kitchen's prices between two copies of the list, in words; empty when nothing did. */
export function priceChanges(before: readonly OutsidePlan[], after: readonly OutsidePlan[]): string[] {
  const key = (p: OutsidePlan) => `${p.name}|${p.per ?? ""}|${p.meals ?? ""}|${p.box ?? ""}`;
  const old = new Map(before.map((p) => [key(p), p]));
  const changes: string[] = [];
  for (const p of after) {
    const was = old.get(key(p));
    if (!was) changes.push(`New: ${planLabel(p)}`);
    else if (was.price_cents !== p.price_cents)
      changes.push(`${planLabel(p)}, was ${dollars(was.price_cents)}${p.per ? ` ${PER[p.per]}` : ""}`);
    old.delete(key(p));
  }
  for (const p of old.values()) changes.push(`No longer listed: ${planLabel(p)}`);
  return before.length === 0 ? [] : changes;
}

/** Price alerts (CASL): the box starts unticked and this exact text and version are stored with the time. */
export const PRICE_ALERT_CONSENT =
  "Email me when a kitchen I saved changes its prices. At most one email a day. I can stop them at any time.";
export const PRICE_ALERT_CONSENT_VERSION = "2026-12-31";

/** The key Clever Puffin links with, e.g. /save?kitchen=<id>. */
export const outsideKitchenId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/);

/** What the public functions return for one kitchen. */
export type OutsideKitchen = {
  id: string;
  name: string;
  town: string | null;
  city: string | null;
  serves: string[];
  towns: string[];
  delivers_to: string[];
  phone: string | null;
  website: string | null;
  delivery_note: string | null;
  note: string | null;
  plans: OutsidePlan[];
  checked_on: string | null;
  requests: number;
};
