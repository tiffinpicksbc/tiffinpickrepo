import { formatCents } from "@/lib/validation/menu";
import { hoursLabel } from "./orders";

// The two emails a customer gets for an order (founder, 2026-12-24: "when order is accepted that's when receipt should
// go"): a short note when they pay, since their card is charged then, and the confirmation with the receipt once the
// kitchen accepts. Pure, so the demo shows exactly what real customers get.

/** "Monday, January 4" for a YYYY-MM-DD date. */
export function firstDayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

const FOOTER = "Tiffin Picks brings customers and local kitchens together.";
const mealsLabel = (n: number) => `${n} ${n === 1 ? "meal" : "meals"}`;

type Email = { subject: string; text: string };

export type PaymentReceived = {
  code: string;
  kitchen: string;
  planName: string | null;
  meals: number;
  totalCents: number;
  orderUrl: string;
  /** Set for a catering booking: "Saturday, March 6" and "6:00 pm" (or null). */
  catering?: { day: string | null; by: string | null } | null;
};

/** Right after payment: the money is taken, the kitchen hasn't confirmed yet. No receipt. */
export function paymentReceivedEmail(o: PaymentReceived): Email {
  if (o.catering) {
    const when = o.catering.day
      ? `, for ${o.catering.day}${o.catering.by ? ` by ${o.catering.by}` : ""}`
      : "";
    return {
      subject: `Booking ${o.code}: payment received, waiting for ${o.kitchen} to accept`,
      text: [
        `Thanks for booking. We've received your payment of ${formatCents(o.totalCents)} for ${o.planName ?? "catering"} from ${o.kitchen}${when}.`,
        `Waiting for ${o.kitchen} to accept the booking. Once it does, we email you the confirmation and your receipt. If it can't take it, you get a full refund and can pick another quote.`,
        `Follow your booking: ${o.orderUrl}`,
        FOOTER,
      ].join("\n\n"),
    };
  }
  return {
    subject: `Order ${o.code}: payment received, waiting for ${o.kitchen} to accept`,
    text: [
      `Thanks for your order. We've received your payment of ${formatCents(o.totalCents)} for ${o.planName ?? "your plan"} (${mealsLabel(o.meals)}) from ${o.kitchen}.`,
      `Waiting for ${o.kitchen} to accept the order. Kitchens usually answer within a day. Once it accepts, we email you the confirmation and your receipt. If it can't take yours, you get a full refund.`,
      `Follow your order: ${o.orderUrl}`,
      FOOTER,
    ].join("\n\n"),
  };
}

export type OrderConfirmed = {
  code: string;
  kitchen: string;
  planName: string | null;
  meals: number;
  /** "Monday, January 4": the first meal, or the event day for catering. */
  firstDay: string | null;
  orderUrl: string;
  changeCutoffHours: number;
  /** Set for a catering booking. */
  catering?: { by: string | null; cancelWindow: string } | null;
  /** `receiptText(customerReceipt(...))`. */
  receipt: string;
};

/** Once the kitchen accepts: the order is on, with the receipt. */
export function orderConfirmedEmail(o: OrderConfirmed): Email {
  if (o.catering) {
    const when = o.firstDay ? ` for ${o.firstDay}${o.catering.by ? ` by ${o.catering.by}` : ""}` : "";
    return {
      subject: `Booking ${o.code} confirmed: ${o.kitchen} accepted your booking`,
      text: [
        `Good news: ${o.kitchen} accepted your catering booking${when}. Your receipt is below.`,
        `Follow your booking: ${o.orderUrl}`,
        `Your booking is with ${o.kitchen}, which cooks and delivers the food. If something is wrong, report it on your booking page: ${o.kitchen} decides what to do under its own policy and answers you. You can cancel up to ${o.catering.cancelWindow} before the delivery for a full refund; after that, talk to the kitchen.`,
        o.receipt,
        FOOTER,
      ].join("\n\n"),
    };
  }
  return {
    subject: `Order ${o.code} confirmed: ${o.kitchen} accepted your order`,
    text: [
      `Good news: ${o.kitchen} accepted your order for ${o.planName ?? "your plan"} (${mealsLabel(o.meals)}).${o.firstDay ? ` Your first meal is planned for ${o.firstDay}.` : ""} Your receipt is below.`,
      `Follow your order, and see each meal: ${o.orderUrl}`,
      `Your order is with ${o.kitchen}, which cooks and delivers your meals. If something is wrong with a meal, report it on your order page: ${o.kitchen} decides what to do under its own policy and answers you. You can change or cancel meals up to ${hoursLabel(o.changeCutoffHours)} before their delivery window. If you cancel a plan, the meals of the week already paid to the kitchen still come, and the rest are refunded.`,
      o.receipt,
      FOOTER,
    ].join("\n\n"),
  };
}
