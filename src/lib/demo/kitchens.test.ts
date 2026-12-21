import { describe, expect, it } from "vitest";
import { CITIES } from "@/lib/constants/cities";
import { DEMO_KITCHENS, demoKitchensFor, findDemoKitchen, formatCad, perMealCents } from "./kitchens";

const cityValues = new Set<string>(CITIES.map((c) => c.value));

describe("demo kitchens", () => {
  it("have unique slugs and names", () => {
    expect(new Set(DEMO_KITCHENS.map((k) => k.slug)).size).toBe(DEMO_KITCHENS.length);
    expect(new Set(DEMO_KITCHENS.map((k) => k.name)).size).toBe(DEMO_KITCHENS.length);
  });

  it("deliver to their own city first and only to service-area cities", () => {
    for (const k of DEMO_KITCHENS) {
      expect(k.deliversTo[0]).toBe(k.city);
      for (const c of k.deliversTo) expect(cityValues.has(c)).toBe(true);
    }
  });

  it("use whole cents and plans that are cheaper per meal than a trial", () => {
    for (const k of DEMO_KITCHENS) {
      expect(Number.isInteger(k.trialPriceCents)).toBe(true);
      for (const p of k.plans) {
        expect(Number.isInteger(p.priceCents)).toBe(true);
        expect(perMealCents(p)).toBeLessThanOrEqual(k.trialPriceCents);
      }
    }
  });

  it("never claim a permit has been checked", () => {
    expect(JSON.stringify(DEMO_KITCHENS).toLowerCase()).not.toMatch(/permit|verified|inspected/);
  });
});

describe("demoKitchensFor", () => {
  it("returns every kitchen, cheapest first, without filters", () => {
    const all = demoKitchensFor();
    expect(all).toHaveLength(DEMO_KITCHENS.length);
    expect(all.map((k) => k.trialPriceCents)).toEqual(
      all.map((k) => k.trialPriceCents).sort((a, b) => a - b),
    );
  });

  it("filters by delivery city and diet", () => {
    const surreyJain = demoKitchensFor("surrey", "jain");
    expect(surreyJain.map((k) => k.slug)).toEqual(["fleetwood-veg-tiffin"]);
    expect(demoKitchensFor("surrey", "no_preference").length).toBeGreaterThan(surreyJain.length);
    expect(demoKitchensFor("bowen_island")).toEqual([]);
  });
});

it("formats Canadian dollars and finds kitchens by slug", () => {
  expect(formatCad(1299)).toBe("$12.99");
  expect(findDemoKitchen("ladner-lunchbox")?.city).toBe("delta");
  expect(findDemoKitchen("nope")).toBeUndefined();
});
