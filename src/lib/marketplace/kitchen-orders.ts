import { z } from "zod";
import { shortCityLabel } from "@/lib/constants/cities";

// Kitchen orders, prep sheet, delivery list and dispatch (milestone 5). Pure code, unit-tested; the database
// functions (accept_order, decline_order, dispatch_delivery, mark_delivered, mark_delivery_failed) enforce the
// same rules.

/** What the kitchen keeps from an order before refunds: the total less our commission. */
export const kitchenEarnsCents = (order: { total_cents: number; commission_cents: number }) =>
  order.total_cents - order.commission_cents;

/** Adds days to a YYYY-MM-DD date. */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Wed, Dec 23" for a YYYY-MM-DD date. */
export const shortDate = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** "11:30" from a Postgres time ("11:30:00"). */
export const hhmm = (time: string) => time.slice(0, 5);

/** "11:30 am" from "11:30" or "11:30:00". */
export function clockLabel(time: string): string {
  const [h, m] = hhmm(time).split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** A Google Maps search link for an address (no API key, nothing tracked by us). */
export function directionsUrl(address: string, city: string): string {
  const cityName = shortCityLabel(city);
  const query = address.toLowerCase().includes(cityName.toLowerCase())
    ? `${address}, BC`
    : `${address}, ${cityName}, BC`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** tel: link for a +1 number. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^+\d]/g, "")}`;

/** +16045550199 → "604-555-0199". */
export const phoneLabel = (phone: string) => phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

/** Deliveries that count towards a day's meals, as in checkout's meals_booked(). */
export const COUNTED_DELIVERY = ["scheduled", "out_for_delivery", "delivered"] as const;

export type DayLoad = {
  date: string;
  meals: number;
  orders: number;
  /** Most meals a day (vendors.daily_capacity), or null for no limit. */
  capacity: number | null;
  /** New-kitchen limit on orders a day (vendor_terms()), or null when none applies that day. */
  orderLimit: number | null;
  full: boolean;
};

/**
 * How full each of the coming days is: meals and orders against the kitchen's daily capacity and, during the
 * new-kitchen period, its daily order limit. `deliveries` are the counted meals of paid, not declined orders.
 */
export function dayLoads(opts: {
  from: string;
  days: number;
  deliveries: readonly { deliver_on: string; order_id: string }[];
  capacity: number | null;
  orderLimit: number | null;
  newKitchenUntil: string | null;
}): DayLoad[] {
  return Array.from({ length: opts.days }, (_, i) => {
    const date = addDays(opts.from, i);
    const today = opts.deliveries.filter((d) => d.deliver_on === date);
    const orders = new Set(today.map((d) => d.order_id)).size;
    const orderLimit =
      opts.orderLimit !== null && opts.newKitchenUntil !== null && date < opts.newKitchenUntil
        ? opts.orderLimit
        : null;
    const full =
      (opts.capacity !== null && today.length >= opts.capacity) ||
      (orderLimit !== null && orders >= orderLimit);
    return { date, meals: today.length, orders, capacity: opts.capacity, orderLimit, full };
  });
}

/** Groups rows by city in a stable order (cities by label, rows in their given order). */
export function groupByCity<T extends { city: string }>(rows: readonly T[]): { city: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(row.city, [...(groups.get(row.city) ?? []), row]);
  return [...groups.entries()]
    .map(([city, rows]) => ({ city, rows }))
    .sort((a, b) => shortCityLabel(a.city).localeCompare(shortCityLabel(b.city)));
}

const reason = (message: string) =>
  z.string().trim().min(3, message).max(300, "Keep it under 300 characters.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Enter a time.");

export const orderIdSchema = z.object({ orderId: z.uuid() });

export const declineSchema = z.object({
  orderId: z.uuid(),
  reason: reason("Tell the customer why, in a few words."),
});

export const dispatchSchema = z
  .object({
    deliveryId: z.uuid(),
    courier: z.string().trim().min(1, "Say who is delivering.").max(60, "Keep the name under 60 characters."),
    etaFrom: time,
    etaTo: time,
  })
  .refine((d) => hhmm(d.etaTo) > hhmm(d.etaFrom), {
    path: ["etaTo"],
    message: "The arrival window must end after it starts.",
  });

export const failSchema = z.object({
  deliveryId: z.uuid(),
  reason: reason("Say what went wrong, in a few words."),
});

export const deliveryIdSchema = z.object({ deliveryId: z.uuid() });

/** Prep sheet and delivery list dates: a real YYYY-MM-DD, or the fallback. */
export const pickDate = (input: unknown, fallback: string) =>
  typeof input === "string" && z.iso.date().safeParse(input).success ? input : fallback;

/** An address reduced for matching: case, spacing and punctuation don't matter ("12 Main St." = "12 main st"). */
export const addressKey = (address: string, city: string) =>
  `${city}|${address.toLowerCase().replace(/[.,#]/g, " ").replace(/\s+/g, " ").trim()}`;

/**
 * Meals going to the same address (shared houses, roommates, offices) put next to each other, in the order the
 * first of them appears, with their place in the stop: one drop-off instead of several trips.
 */
export function sameAddressStops<T extends { city: string; address: string }>(
  rows: readonly T[],
): { row: T; stop: number; ofStop: number; inStop: number }[] {
  const stops = new Map<string, T[]>();
  for (const row of rows) {
    const key = addressKey(row.address, row.city);
    stops.set(key, [...(stops.get(key) ?? []), row]);
  }
  return [...stops.values()].flatMap((meals, i) =>
    meals.map((row, j) => ({ row, stop: i + 1, ofStop: j + 1, inStop: meals.length })),
  );
}
