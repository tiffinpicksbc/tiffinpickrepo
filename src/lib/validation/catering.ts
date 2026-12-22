import { z } from "zod";
import { CITIES } from "@/lib/constants/cities";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { optionalText, requiredPhone } from "@/lib/validation/fields";
import { dollarsToCents } from "@/lib/validation/menu";

// Catering (milestone 7). The database checks everything again (dates, cities, matching kitchens); these give
// people clear messages first. Prices are never taken from a customer's form.

const money = (required: boolean, label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") {
        if (required) {
          ctx.addIssue({ code: "custom", message: `Enter the ${label}.` });
          return z.NEVER;
        }
        return null;
      }
      const cents = dollarsToCents(v);
      if (cents === null) {
        ctx.addIssue({ code: "custom", message: "Enter an amount like 850 or 850.00." });
        return z.NEVER;
      }
      return cents;
    });

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");

/** A customer's event request. */
export const cateringRequestSchema = z.object({
  city: z.enum(CITIES.map((c) => c.value) as [string, ...string[]], "Please pick the event's city."),
  eventOn: z.iso.date("Please pick the event date."),
  deliverAt: time,
  guests: z.coerce
    .number("Enter the number of guests.")
    .int("Enter a whole number.")
    .min(10, "Catering is for 10 guests or more.")
    .max(1000, "For more than 1,000 guests, please email us."),
  diets: z.array(z.enum(PICKABLE_DIETS.map((d) => d.value) as [string, ...string[]])).default([]),
  budget: money(false, "budget").pipe(
    z.number().min(100, "Enter a budget of at least $1, or leave it empty.").nullable(),
  ),
  details: optionalText(1000),
});
export type CateringRequestForm = z.infer<typeof cateringRequestSchema>;

/** A kitchen's quote. */
export const cateringQuoteSchema = z.object({
  requestId: z.uuid(),
  food: money(true, "price for the food").pipe(z.number().min(100, "Enter the price for the food.")),
  deliveryFee: money(false, "delivery fee").transform((v) => v ?? 0),
  menu: z
    .string()
    .trim()
    .min(10, "Say what you'll bring: dishes and quantities.")
    .max(1000, "Please keep the menu under 1,000 characters."),
  validUntil: z.iso.date("Pick the last day the customer can accept."),
});
export type CateringQuoteForm = z.infer<typeof cateringQuoteSchema>;

/** Delivery details when a customer accepts a quote. */
export const acceptQuoteSchema = z.object({
  quoteId: z.uuid(),
  name: z.string().trim().min(1, "Please enter your name.").max(80, "Please keep this under 80 characters."),
  phone: requiredPhone,
  address: z
    .string()
    .trim()
    .min(5, "Please enter the full delivery address.")
    .max(300, "Please keep this under 300 characters."),
  notes: optionalText(300),
});
export type AcceptQuoteForm = z.infer<typeof acceptQuoteSchema>;

export const CATERING_REQUEST_STATUS_LABELS: Record<string, string> = {
  open: "Waiting for quotes",
  booked: "Booked",
  closed: "Closed",
};

export const QUOTE_STATUS_LABELS: Record<string, string> = {
  sent: "Sent",
  expired: "Expired",
  withdrawn: "Withdrawn",
  accepted: "Accepted",
  declined: "Not chosen",
};

/** "6:00 pm" from "18:00". */
export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "Saturday, January 9" from an ISO date. */
export function eventDateLabel(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Free-cancellation windows a kitchen can pick, in hours. The database allows 12 hours to 14 days. */
export const CANCEL_WINDOWS = [
  { hours: 12, label: "12 hours" },
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "2 days" },
  { hours: 72, label: "3 days" },
  { hours: 96, label: "4 days" },
  { hours: 168, label: "1 week" },
  { hours: 336, label: "2 weeks" },
] as const;

/** "24 hours", "3 days", "1 week" for a window in hours. */
export function cancelWindowLabel(hours: number): string {
  const known = CANCEL_WINDOWS.find((w) => w.hours === hours);
  if (known) return known.label;
  return hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`;
}
