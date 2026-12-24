import { describe, expect, it } from "vitest";
import {
  centsToField,
  dishSchema,
  planTemplateSchema,
  dollarsToCents,
  formatCents,
  isoWeekday,
  parseDeliverySettings,
  planSchema,
  weekOf,
} from "./menu";

describe("money", () => {
  it("parses dollars into cents and back", () => {
    expect(dollarsToCents("12")).toBe(1200);
    expect(dollarsToCents("$12.5")).toBe(1250);
    expect(dollarsToCents("89.99")).toBe(8999);
    expect(dollarsToCents("12.345")).toBeNull();
    expect(dollarsToCents("-3")).toBeNull();
    expect(dollarsToCents("ten")).toBeNull();
    expect(formatCents(1250)).toBe("$12.50");
    expect(formatCents(1200)).toBe("$12");
    expect(centsToField(1250)).toBe("12.50");
    expect(centsToField(300)).toBe("3");
  });
});

describe("dishes", () => {
  const dish = {
    id: "",
    name: "Dal makhani",
    description: "",
    diets: ["veg"],
    contains: ["milk"],
    mayContain: [],
  };
  it("need a name and a diet, and an allergen cannot be both in and near the dish", () => {
    expect(dishSchema.parse(dish)).toMatchObject({ id: null, description: null, contains: ["milk"] });
    expect(dishSchema.safeParse({ ...dish, name: " " }).success).toBe(false);
    expect(dishSchema.safeParse({ ...dish, diets: [] }).success).toBe(false);
    expect(dishSchema.safeParse({ ...dish, contains: ["gluten"] }).success).toBe(false);
    const both = dishSchema.safeParse({ ...dish, mayContain: ["milk"] });
    expect(both.success).toBe(false);
  });
});

describe("plans", () => {
  const plan = {
    id: "",
    kind: "weekly",
    name: "Weekday lunch",
    whatIsInAMeal: "Dal, sabzi, rotis",
    meals: "5",
    price: "79.50",
  };
  it("parse meals and price in cents, and refuse impossible values", () => {
    expect(planSchema.parse(plan)).toMatchObject({ meals: 5, price: 7950, kind: "weekly" });
    for (const bad of [
      { meals: "0" },
      { meals: "63" },
      { price: "0.50" },
      { price: "6000" },
      { kind: "daily" },
    ]) {
      expect(planSchema.safeParse({ ...plan, ...bad }).success).toBe(false);
    }
  });
});

describe("delivery settings", () => {
  const form = {
    cities: ["surrey", "delta"],
    fee: "3",
    minimum: "",
    capacity: "40",
    "day-1": "on",
    "start-1": "11:30",
    "end-1": "13:30",
    "start-2": "11:30",
    "end-2": "13:30",
  };

  it("keep only the ticked days, with valid windows", () => {
    const parsed = parseDeliverySettings({ ...form, minimum: "0" });
    expect(parsed).toEqual({
      success: true,
      data: {
        cities: ["surrey", "delta"],
        fee: 300,
        minimum: 0,
        capacity: 40,
        days: [{ weekday: 1, start: "11:30", end: "13:30" }],
      },
    });
  });

  it("explain each problem", () => {
    const parsed = parseDeliverySettings({ ...form, cities: [], minimum: "abc", "end-1": "11:45" });
    expect(parsed.success).toBe(false);
    expect(parsed.success ? {} : parsed.errors).toMatchObject({
      cities: "Pick at least one city.",
      minimum: "Enter a minimum from $0 to $1000.",
      "end-1": "The window must end at least 30 minutes after it starts.",
    });
    const noDays = parseDeliverySettings({ ...form, minimum: "0", "day-1": undefined });
    expect(noDays.success ? {} : noDays.errors).toEqual({ days: "Pick at least one delivery day." });
  });
});

describe("weeks", () => {
  it("start on Monday", () => {
    expect(weekOf("2027-01-14")).toEqual([
      "2027-01-11",
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
      "2027-01-17",
    ]);
    expect(weekOf("2027-01-17")[0]).toBe("2027-01-11");
    expect(isoWeekday("2027-01-11")).toBe(1);
    expect(isoWeekday("2027-01-17")).toBe(7);
  });
});

describe("planTemplateSchema", () => {
  const base = { id: "", kind: "monthly", name: "4 weeks", whatIsInAMeal: "Dal, rice", meals: "20" };
  it("takes a plan without a price, with an optional note and order", () => {
    expect(planTemplateSchema.parse(base)).toMatchObject({ id: null, meals: 20, note: "", sortOrder: 0 });
    expect(planTemplateSchema.parse({ ...base, note: " 20 meals ", sortOrder: "15" })).toMatchObject({
      note: "20 meals",
      sortOrder: 15,
    });
  });
  it("refuses bad meals, long notes and odd order numbers", () => {
    expect(planTemplateSchema.safeParse({ ...base, meals: "70" }).success).toBe(false);
    expect(planTemplateSchema.safeParse({ ...base, note: "x".repeat(81) }).success).toBe(false);
    expect(planTemplateSchema.safeParse({ ...base, sortOrder: "-1" }).success).toBe(false);
  });
});
