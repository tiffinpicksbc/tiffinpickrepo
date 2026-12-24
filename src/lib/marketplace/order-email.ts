import { formatCents } from "@/lib/validation/menu";
import { hoursLabel } from "./orders";

// The email a customer gets when a plan order is paid. Pure, so the demo shows exactly the email real customers get
// (founder, 2026-12-24: "this is how the receipt will be sent to you").

export type PlanConfirmation = {
  code: string;
  kitchen: string;
  planName: string | null;
  meals: number;
  totalCents: number;
  /** "Monday, January 4", or null when no meal is scheduled yet. */
  firstDay: string | null;
  orderUrl: string;
  changeCutoffHours: number;
  /** `receiptText(customerReceipt(...))`. */
  receipt: string;
};

/** "Monday, January 4" for a YYYY-MM-DD date. */
export function firstDayLabel(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function planConfirmationEmail(o: PlanConfirmation): { subject: string; text: string } {
  const meals = `${o.meals} ${o.meals === 1 ? "meal" : "meals"}`;
  return {
    subject: `Order ${o.code}: ${o.kitchen} has your order`,
    text: [
      `Thanks for your order. You paid ${formatCents(o.totalCents)} for ${o.planName ?? "your plan"} (${meals}) from ${o.kitchen}.`,
      `${o.kitchen} confirms new orders, usually within a day. If it can't take yours, you get a full refund.${o.firstDay ? ` Your first meal is planned for ${o.firstDay}.` : ""}`,
      `Follow your order, and see each meal: ${o.orderUrl}`,
      `Your order is with ${o.kitchen}, which cooks and delivers your meals. If something is wrong with a meal, report it on your order page: ${o.kitchen} decides what to do under its own policy and answers you. You can change or cancel meals up to ${hoursLabel(o.changeCutoffHours)} before their delivery window; cancelling refunds every meal not yet on its way.`,
      o.receipt,
      "Tiffin Picks brings customers and local kitchens together.",
    ].join("\n\n"),
  };
}
