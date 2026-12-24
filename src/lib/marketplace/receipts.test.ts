import { describe, expect, it } from "vitest";
import { customerReceipt, kitchenReceipt, receiptDate, receiptText } from "./receipts";

const order = {
  code: "TP-1A2B3C",
  plan_name: "Weekly veg",
  meals: 5,
  subtotal_cents: 6000,
  delivery_fee_cents: 1000,
  tax_cents: 0,
  total_cents: 7000,
  refunded_cents: 0,
  paid_at: "2026-12-22T22:05:00Z",
  created_at: "2026-12-22T22:00:00Z",
};

describe("receipts", () => {
  it("prints the customer's food, delivery and total, with no tip or tax", () => {
    const r = customerReceipt({ ...order, kitchen_name: "Asha's Kitchen" });
    expect(r.items).toEqual([
      { label: "Weekly veg", cents: 6000 },
      { label: "Delivery", cents: 1000 },
    ]);
    expect(r.total).toEqual({ label: "Total paid", cents: 7000 });
    expect(r.after).toEqual([]);
    expect(r.detail).toBe("5 meals");
    expect(r.date).toBe(receiptDate("2026-12-22T22:05:00Z"));
  });

  it("shows refunds, and a tax line only when an order has tax", () => {
    const r = customerReceipt({
      ...order,
      kitchen_name: "K",
      refunded_cents: 1400,
      tax_cents: 350,
      total_cents: 7350,
    });
    expect(r.items.at(-1)).toEqual({ label: "GST", cents: 350 });
    expect(r.after).toEqual([{ label: "Refunded", cents: -1400 }]);
  });

  it("gives the kitchen its commission and what it earns", () => {
    const r = kitchenReceipt({ ...order, customer_name: "Bilal", commission_cents: 900 }, "Asha's Kitchen");
    expect(r.total).toEqual({ label: "Customer paid", cents: 7000 });
    expect(r.after).toEqual([
      { label: "Tiffin Picks commission", cents: -900 },
      { label: "You earn", cents: 6100, strong: true },
    ]);
  });

  it("shows a Tiffin Picks credit; the kitchen still earns the same", () => {
    // A $5 credit: the customer pays $65 and our commission drops from $9 to $4.
    const credited = { ...order, total_cents: 6500 };
    expect(customerReceipt({ ...credited, kitchen_name: "K" }).items.at(-1)).toEqual({
      label: "Tiffin Picks credit",
      cents: -500,
    });
    const k = kitchenReceipt({ ...credited, customer_name: "B", commission_cents: 400 }, "K");
    expect(k.after.at(-1)).toEqual({ label: "You earn", cents: 6100, strong: true });
  });

  it("dates in Vancouver time", () => {
    expect(receiptDate("2026-12-23T03:30:00Z")).toContain("22");
  });
});

describe("receiptText", () => {
  it("lists the same lines as the receipt, with money as dollars", () => {
    const text = receiptText(
      kitchenReceipt({ ...order, customer_name: "Sam", commission_cents: 900 }, "Asha's Kitchen"),
    );
    expect(text).toContain("Receipt for order TP-1A2B3C");
    expect(text).toContain("Weekly veg: $60.00\nDelivery: $10.00\nCustomer paid: $70.00");
    expect(text).toContain("Tiffin Picks commission: -$9.00\nYou earn: $61.00");
  });
});

describe("GST on receipts", () => {
  it("shows the kitchen's GST with its rate and GST number, only when the order charged GST", () => {
    const base = {
      code: "TP-GST1",
      kitchen_name: "K",
      plan_name: "Lunch",
      meals: 5,
      subtotal_cents: 12000,
      delivery_fee_cents: 1250,
      refunded_cents: 0,
      created_at: "2027-01-04T18:00:00Z",
    };
    const taxed = customerReceipt({
      ...base,
      tax_cents: 663,
      tax_rate_bps: 500,
      gst_number: "123456789RT0001",
      total_cents: 13913,
    });
    expect(taxed.items).toContainEqual({ label: "GST (5%)", cents: 663 });
    expect(taxed.taxNumber).toBe("123456789RT0001");
    expect(receiptText(taxed)).toContain("GST no. 123456789RT0001");
    const plain = customerReceipt({
      ...base,
      tax_cents: 0,
      gst_number: "123456789RT0001",
      total_cents: 13250,
    });
    expect(plain.items.map((l) => l.label)).not.toContain("GST (5%)");
    expect(plain.taxNumber).toBeUndefined();
  });
});
