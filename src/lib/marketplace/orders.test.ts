import { describe, expect, it } from "vitest";
import { orderStatusLabel, phoneLabel, safeAccountNext } from "./orders";

describe("orders", () => {
  it("only sends customers back to their own pages after signing in", () => {
    expect(safeAccountNext("/account/orders/123")).toBe("/account/orders/123");
    expect(safeAccountNext("/kitchens/sample-kitchen?plan=abc")).toBe("/kitchens/sample-kitchen?plan=abc");
    for (const bad of [
      "//evil.example",
      "https://evil.example",
      "/admin",
      "/kitchen",
      "/account\\..",
      null,
      3,
    ]) {
      expect(safeAccountNext(bad)).toBe("/account");
    }
  });

  it("describes statuses and phone numbers in plain words", () => {
    expect(orderStatusLabel("awaiting_kitchen")).toBe("Waiting for the kitchen to confirm");
    expect(phoneLabel("+16045550199")).toBe("604-555-0199");
  });
});
