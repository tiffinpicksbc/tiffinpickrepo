// Plain words for order and delivery states, as customers see them.

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  awaiting_kitchen: "Waiting for the kitchen to confirm",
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
  typeof next === "string" && /^\/(account|kitchens)(\/[a-z0-9\-/]*)?(\?[a-zA-Z0-9=&\-_%.,]*)?$/.test(next)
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
