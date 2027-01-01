// Plain words for order and delivery states, as customers see them.

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  awaiting_kitchen: "Waiting for the kitchen to accept the order",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined by the kitchen, refunded",
};

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  skipped: "Skipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed: "Not delivered",
  cancelled: "Cancelled",
};

export const orderStatusLabel = (status: string) => ORDER_STATUS_LABELS[status] ?? status;
export const deliveryStatusLabel = (status: string) => DELIVERY_STATUS_LABELS[status] ?? status;

/** "+16045550199" → "604-555-0199". */
export function phoneLabel(e164: string): string {
  const digits = e164.replace(/^\+1/, "");
  return /^\d{10}$/.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : e164;
}

/** Pages a customer may be sent back to after signing in (no other sites, no other areas). Otherwise My orders. */
export const safeAccountNext = (next: unknown) =>
  typeof next === "string" &&
  /^\/(account|kitchens|save|catering)(\/[a-z0-9\-/]*)?(\?[a-zA-Z0-9=&\-_%.,]*)?$/.test(next)
    ? next
    : "/account";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

/** "Expected 12:10 p.m.–12:40 p.m." from the kitchen's dispatch details, or null. */
export function etaLabel(from: string | null, to: string | null): string | null {
  if (!from) return null;
  return to ? `Expected ${time(from)}–${time(to)}` : `Expected around ${time(from)}`;
}

export type MenuDish = { name: string; contains: string[]; mayContain: string[] };

/**
 * The kitchen's dishes for each date it has set a menu (its public menu covers the next 14 days), so a customer
 * sees what is cooked on each of their meal days and can skip one they don't want.
 */
export function menuByDate(kitchen: {
  dishes: { id: string; name: string; contains: string[]; may_contain: string[] }[];
  menu: { date: string; dishes: string[] }[];
}): Map<string, MenuDish[]> {
  const byId = new Map(kitchen.dishes.map((d) => [d.id, d]));
  return new Map(
    kitchen.menu.map((day) => [
      day.date,
      day.dishes.flatMap((id) => {
        const d = byId.get(id);
        return d ? [{ name: d.name, contains: d.contains, mayContain: d.may_contain }] : [];
      }),
    ]),
  );
}

/** What a day's dishes contain and may contain, together; "may contain" leaves out what is already contained. */
export function dayAllergens(dishes: MenuDish[]): { contains: string[]; mayContain: string[] } {
  const contains = [...new Set(dishes.flatMap((d) => d.contains))];
  const mayContain = [...new Set(dishes.flatMap((d) => d.mayContain))].filter((a) => !contains.includes(a));
  return { contains, mayContain };
}

/** "12 hours", "1 hour", "2 days" for a cut-off in hours (whole days from 24 up). */
export function hoursLabel(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) return hours === 24 ? "24 hours" : `${hours / 24} days`;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}
