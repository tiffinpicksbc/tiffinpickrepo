import { formatBps } from "@/lib/marketplace/terms";

/**
 * A kitchen's own invite link (founder, 2026-12-25): /k/<code>. A customer who orders from that kitchen while the link
 * is remembered is the kitchen's own customer, at the lower commission.
 */
export const KITCHEN_LINK_COOKIE = "tp_kitchen";
export const isKitchenInviteCode = (code: string) => /^[A-HJ-NP-Z2-9]{8}$/i.test(code);

export type CustomerSource = "kitchen" | "platform";

/** How a kitchen's order list names who found the customer. */
export const SOURCE_LABELS: Record<CustomerSource, string> = {
  kitchen: "Your customer",
  platform: "Found by Tiffin Picks",
};

export type CommissionModel = {
  foundBps: number;
  foundIntroMonths: number;
  foundLaterBps: number;
  ownBps: number;
  linkDays: number;
  claimDays: number;
};

/** The model in plain words, for the kitchen's invite page. A kitchen's own lower rate is never raised. */
export function describeCommissionModel(m: CommissionModel, kitchenBps: number | null): string[] {
  const found = kitchenBps ?? m.foundBps;
  const later = Math.min(found, m.foundLaterBps);
  const own = Math.min(found, m.ownBps);
  const months = m.foundIntroMonths === 1 ? "month" : "months";
  return [
    `Customers who join through your link: ${formatBps(own)} commission on the food, from the start.`,
    m.foundIntroMonths > 0 && later !== found
      ? `Customers Tiffin Picks finds for you: ${formatBps(found)} for their first ${m.foundIntroMonths} ${months} with you, then ${formatBps(later)}.`
      : `Customers Tiffin Picks finds for you: ${formatBps(later)}.`,
    `Your link is remembered for ${m.linkDays} days, so a customer who orders a few days later still counts.`,
    m.claimDays > 0
      ? `Already knew a customer who came another way? Within ${m.claimDays} days of their first order, press "I already knew this customer" on your orders. The customer confirms it.`
      : "",
  ].filter(Boolean);
}
