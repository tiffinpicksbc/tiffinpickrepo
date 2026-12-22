import { describe, expect, it } from "vitest";
import { cadBalance, compareCharges, compareKitchens } from "./reconcile";

describe("cadBalance", () => {
  it("adds available and pending CAD, ignoring other currencies", () => {
    expect(
      cadBalance({
        available: [
          { amount: 1200, currency: "cad" },
          { amount: 999, currency: "usd" },
        ],
        pending: [{ amount: 300, currency: "cad" }],
      }),
    ).toBe(1500);
  });
});

describe("compareKitchens", () => {
  it("reports only kitchens whose Stripe balance differs from the ledger", () => {
    const findings = compareKitchens(
      [
        { vendor_id: "v1", balance_cents: 1500 },
        { vendor_id: "v2", balance_cents: 900 },
        { vendor_id: "v3", balance_cents: 100 },
      ],
      new Map([
        ["v1", 1500],
        ["v2", 400],
      ]),
    );
    expect(findings).toEqual([
      { kind: "kitchen_balance", subject: "v2", vendorId: "v2", orderId: null, expected: 900, actual: 400 },
    ]);
  });
});

describe("compareKitchens rounding", () => {
  it("allows 1 cent per refund for Stripe's proportional rounding, and no more", () => {
    const ledger = [{ vendor_id: "v1", balance_cents: 1000, rounding_allowance_cents: 2 }];
    expect(compareKitchens(ledger, new Map([["v1", 998]]))).toEqual([]);
    expect(compareKitchens(ledger, new Map([["v1", 1002]]))).toEqual([]);
    expect(compareKitchens(ledger, new Map([["v1", 997]]))).toHaveLength(1);
    expect(
      compareKitchens(
        [{ vendor_id: "v1", balance_cents: 1000, rounding_allowance_cents: 0 }],
        new Map([["v1", 999]]),
      ),
    ).toHaveLength(1);
  });
});

describe("compareCharges", () => {
  const books = [
    { charge_id: "ch_ok", order_id: "o1", vendor_id: "v1", recorded: true, refunded_cents: 500 },
    { charge_id: "ch_refund", order_id: "o2", vendor_id: "v1", recorded: true, refunded_cents: 0 },
    { charge_id: "ch_unrecorded", order_id: "o3", vendor_id: "v2", recorded: false, refunded_cents: 0 },
    { charge_id: "ch_no_order", order_id: null, vendor_id: null, recorded: false, refunded_cents: null },
    { charge_id: "ch_other", order_id: null, vendor_id: null, recorded: false, refunded_cents: null },
  ];
  const charge = (id: string, refunded = 0, ours = true) => ({
    id,
    amount: 3000,
    amount_refunded: refunded,
    ours,
  });

  it("passes charges that are on the ledger with the same refunded total", () => {
    expect(compareCharges([charge("ch_ok", 500)], books)).toEqual([]);
  });

  it("reports a paid charge missing from the ledger or from any order", () => {
    expect(compareCharges([charge("ch_unrecorded"), charge("ch_no_order")], books)).toEqual([
      {
        kind: "charge_not_recorded",
        subject: "ch_unrecorded",
        vendorId: "v2",
        orderId: "o3",
        expected: 0,
        actual: 3000,
      },
      {
        kind: "charge_not_recorded",
        subject: "ch_no_order",
        vendorId: null,
        orderId: null,
        expected: 0,
        actual: 3000,
      },
    ]);
  });

  it("reports a refund Stripe made that the order does not show", () => {
    expect(compareCharges([charge("ch_refund", 1000)], books)).toEqual([
      {
        kind: "refund_total",
        subject: "ch_refund",
        vendorId: "v1",
        orderId: "o2",
        expected: 0,
        actual: 1000,
      },
    ]);
  });

  it("ignores charges that are not marketplace orders", () => {
    expect(compareCharges([charge("ch_other", 0, false)], books)).toEqual([]);
  });
});
