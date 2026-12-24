import { describe, expect, it } from "vitest";
import { firstDayLabel, planConfirmationEmail } from "./order-email";

describe("planConfirmationEmail", () => {
  const base = {
    code: "TP-1",
    kitchen: "K",
    planName: "5 meals a week",
    meals: 5,
    totalCents: 6249,
    firstDay: firstDayLabel("2027-01-04"),
    orderUrl: "https://tiffinpicks.ca/account/orders/x",
    changeCutoffHours: 12,
    receipt: "RECEIPT",
  };
  it("says what was paid, the first day, the change window and includes the receipt", () => {
    const { subject, text } = planConfirmationEmail(base);
    expect(subject).toBe("Order TP-1: K has your order");
    expect(text).toContain("You paid $62.49 for 5 meals a week (5 meals) from K.");
    expect(text).toContain("Your first meal is planned for Monday, January 4.");
    expect(text).toContain("up to 12 hours before");
    expect(text).toContain("RECEIPT");
  });
  it("uses the change window in force", () => {
    expect(planConfirmationEmail({ ...base, changeCutoffHours: 24 }).text).toContain("up to 24 hours before");
  });
});
