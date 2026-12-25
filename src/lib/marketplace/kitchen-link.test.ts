import { describe, expect, it } from "vitest";
import { describeCommissionModel, isKitchenInviteCode } from "./kitchen-link";

const model = {
  foundBps: 1500,
  foundIntroMonths: 2,
  foundLaterBps: 1000,
  ownBps: 500,
  linkDays: 30,
  claimDays: 14,
};

describe("kitchen link", () => {
  it("accepts 8-letter codes without look-alike letters", () => {
    expect(isKitchenInviteCode("ABCD2345")).toBe(true);
    expect(isKitchenInviteCode("abcd2345")).toBe(true);
    expect(isKitchenInviteCode("ABCD0123")).toBe(false);
    expect(isKitchenInviteCode("ABC")).toBe(false);
  });

  it("explains the rates in plain words", () => {
    expect(describeCommissionModel(model, null)).toEqual([
      "Customers who join through your link: 5% commission on the food, from the start.",
      "Customers Tiffin Picks finds for you: 15% for their first 2 months with you, then 10%.",
      "Your link is remembered for 30 days, so a customer who orders a few days later still counts.",
      'Already knew a customer who came another way? Within 14 days of their first order, press "I already knew this customer" on your orders. The customer confirms it.',
    ]);
  });

  it("never raises a kitchen's own lower rate", () => {
    const lines = describeCommissionModel(model, 400);
    expect(lines[0]).toContain(": 4% commission");
    expect(lines[1]).toBe("Customers Tiffin Picks finds for you: 4%.");
  });
});
