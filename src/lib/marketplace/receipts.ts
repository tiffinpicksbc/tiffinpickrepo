import { orderCreditCents } from "@/lib/stripe/checkout";
import { kitchenEarnsCents } from "./kitchen-orders";

// What the order receipts print (founder, 2026-12-22). No tip (not part of Tiffin Picks) and no tax line: tax_cents
// stays 0 until an accountant confirms the rules, and a tax line appears only if an order has one.

export type ReceiptLine = { label: string; cents: number; strong?: boolean };

export type Receipt = {
  store: string;
  address?: string;
  date?: string;
  orderNumber: string;
  detail: string;
  items: ReceiptLine[];
  total: ReceiptLine;
  after: ReceiptLine[];
  message: string;
};

type Order = {
  code: string;
  plan_name: string | null;
  meals: number;
  subtotal_cents: number;
  delivery_fee_cents: number;
  tax_cents?: number;
  total_cents: number;
  refunded_cents: number;
  paid_at?: string | null;
  created_at: string;
};

const mealsLabel = (n: number) => `${n} ${n === 1 ? "meal" : "meals"}`;

/** "Tue 22 Dec 2026, 14:05", Vancouver time. */
export function receiptDate(iso: string): string {
  return new Date(iso).toLocaleString("en-CA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Vancouver",
  });
}

function bought(order: Order): ReceiptLine[] {
  const lines: ReceiptLine[] = [
    { label: order.plan_name ?? "Catering", cents: order.subtotal_cents },
    { label: "Delivery", cents: order.delivery_fee_cents },
  ];
  if (order.tax_cents) lines.push({ label: "Tax", cents: order.tax_cents });
  const credit = orderCreditCents(order);
  // Paid by Tiffin Picks out of its commission, never by the kitchen.
  if (credit > 0) lines.push({ label: "Tiffin Picks credit", cents: -credit });
  return lines;
}

/** "$12.50", "-$9.00". */
export const receiptMoney = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;

/** The receipt as plain text, for emails: the same lines as the receipt page. */
export function receiptText(r: Receipt): string {
  const line = (l: ReceiptLine) => `${l.label}: ${receiptMoney(l.cents)}`;
  return [
    `Receipt for order ${r.orderNumber}`,
    [r.store, r.address, r.date, r.detail].filter(Boolean).join("\n"),
    [...r.items.map(line), line(r.total), ...r.after.map(line)].join("\n"),
  ].join("\n\n");
}

/** The customer's receipt, from the kitchen they ordered from. */
export function customerReceipt(order: Order & { kitchen_name: string }): Receipt {
  return {
    store: order.kitchen_name,
    address: "Ordered through Tiffin Picks",
    date: receiptDate(order.paid_at ?? order.created_at),
    orderNumber: order.code,
    detail: mealsLabel(order.meals),
    items: bought(order),
    total: { label: "Total paid", cents: order.total_cents },
    after: order.refunded_cents > 0 ? [{ label: "Refunded", cents: -order.refunded_cents }] : [],
    message: "Thank you for ordering from a local kitchen",
  };
}

/** The kitchen's copy: what the customer paid, our commission, and what the kitchen earns. */
export function kitchenReceipt(
  order: Order & { customer_name: string; commission_cents: number },
  kitchenName: string,
): Receipt {
  const after: ReceiptLine[] = [{ label: "Tiffin Picks commission", cents: -order.commission_cents }];
  if (order.refunded_cents > 0) after.push({ label: "Refunded", cents: -order.refunded_cents });
  after.push({ label: "You earn", cents: kitchenEarnsCents(order), strong: true });
  return {
    store: kitchenName,
    address: `For ${order.customer_name}`,
    date: receiptDate(order.paid_at ?? order.created_at),
    orderNumber: order.code,
    detail: mealsLabel(order.meals),
    items: bought(order),
    total: { label: "Customer paid", cents: order.total_cents },
    after,
    message: "Paid out on your payout schedule",
  };
}
