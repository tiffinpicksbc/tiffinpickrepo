import { describe, expect, it } from "vitest";
import {
  dayAllergens,
  hoursLabel,
  menuByDate,
  orderStatusLabel,
  phoneLabel,
  safeAccountNext,
} from "./orders";

describe("orders", () => {
  it("only sends customers back to their own pages after signing in", () => {
    expect(safeAccountNext("/account/orders/123")).toBe("/account/orders/123");
    expect(safeAccountNext("/kitchens/sample-kitchen?plan=abc")).toBe("/kitchens/sample-kitchen?plan=abc");
    expect(safeAccountNext("/save?kitchen=sample-tiffin&ask=1")).toBe("/save?kitchen=sample-tiffin&ask=1");
    expect(safeAccountNext("/catering?city=surrey")).toBe("/catering?city=surrey");
    for (const bad of [
      "//evil.example",
      "https://evil.example",
      "/admin",
      "/kitchen",
      "/cateringx",
      "/account\\..",
      "/saved",
      "/save//evil.example",
      null,
      3,
    ]) {
      expect(safeAccountNext(bad)).toBe("/account");
    }
  });

  it("describes statuses and phone numbers in plain words", () => {
    expect(orderStatusLabel("awaiting_kitchen")).toBe("Waiting for the kitchen to accept the order");
    expect(phoneLabel("+16045550199")).toBe("604-555-0199");
  });
});

describe("menuByDate and dayAllergens", () => {
  const kitchen = {
    dishes: [
      { id: "d1", name: "Dal makhani", contains: ["milk"], may_contain: [] },
      { id: "d2", name: "Roti", contains: ["wheat"], may_contain: ["sesame", "milk"] },
    ],
    menu: [
      { date: "2027-01-04", dishes: ["d1", "d2"] },
      { date: "2027-01-05", dishes: ["d2", "gone"] },
    ],
  };

  it("lists each date's dishes by name, skipping dishes that are no longer listed", () => {
    const menu = menuByDate(kitchen);
    expect(menu.get("2027-01-04")?.map((d) => d.name)).toEqual(["Dal makhani", "Roti"]);
    expect(menu.get("2027-01-05")?.map((d) => d.name)).toEqual(["Roti"]);
    expect(menu.get("2027-01-06")).toBeUndefined();
  });

  it("combines a day's allergens without listing one as both", () => {
    expect(dayAllergens(menuByDate(kitchen).get("2027-01-04")!)).toEqual({
      contains: ["milk", "wheat"],
      mayContain: ["sesame"],
    });
  });
});

describe("hoursLabel", () => {
  it("says hours, or whole days from two days up", () => {
    expect(hoursLabel(1)).toBe("1 hour");
    expect(hoursLabel(12)).toBe("12 hours");
    expect(hoursLabel(24)).toBe("24 hours");
    expect(hoursLabel(36)).toBe("36 hours");
    expect(hoursLabel(48)).toBe("2 days");
  });
});
