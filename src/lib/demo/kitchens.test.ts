import { describe, expect, it } from "vitest";
import { ALLERGENS } from "@/lib/constants/allergens";
import { CITIES } from "@/lib/constants/cities";
import {
  compareSelection,
  DEMO_KITCHENS,
  demoKitchensFor,
  findDemoKitchen,
  formatCad,
  listsAllergen,
  lowestPerMealCents,
  perMealCents,
  sortDemoKitchens,
} from "./kitchens";

const cityValues = new Set<string>(CITIES.map((c) => c.value));

describe("demo kitchens", () => {
  it("list allergens from the known list, never the same one twice", () => {
    const known = new Set<string>(ALLERGENS.map((a) => a.value));
    for (const k of DEMO_KITCHENS) {
      const all = [...k.allergens.contains, ...k.allergens.mayContain];
      for (const a of all) expect(known.has(a)).toBe(true);
      expect(new Set(all).size).toBe(all.length);
    }
  });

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
    const surreyJain = demoKitchensFor("surrey", ["jain"]);
    expect(surreyJain.map((k) => k.slug)).toEqual(["fleetwood-veg-tiffin"]);
    expect(demoKitchensFor("surrey", ["no_preference"]).length).toBeGreaterThan(surreyJain.length);
  });

  it("needs a kitchen to cook every diet picked", () => {
    const both = demoKitchensFor(undefined, ["veg", "non_veg"]);
    expect(both.length).toBeGreaterThan(0);
    for (const k of both) expect(k.diets).toEqual(expect.arrayContaining(["veg", "non_veg"]));
    expect(demoKitchensFor(undefined, ["jain", "halal"])).toEqual([]);
  });

  it("leaves out kitchens that contain or may contain an allergen to avoid", () => {
    const noPeanuts = demoKitchensFor(undefined, [], ["peanuts"]).map((k) => k.slug);
    expect(noPeanuts).not.toContain("fleetwood-veg-tiffin"); // contains
    expect(noPeanuts).not.toContain("no-3-road-dosa-tiffin"); // may contain
    expect(noPeanuts).toContain("newton-family-rasoi");
    const noMilkOrWheat = demoKitchensFor(undefined, [], ["milk", "wheat"]);
    for (const k of noMilkOrWheat) expect(listsAllergen(k, "milk") || listsAllergen(k, "wheat")).toBe(false);
    expect(demoKitchensFor("bowen_island")).toEqual([]);
  });
});

it("formats Canadian dollars and finds kitchens by slug", () => {
  expect(formatCad(1299)).toBe("$12.99");
  expect(findDemoKitchen("ladner-lunchbox")?.city).toBe("delta");
  expect(findDemoKitchen("nope")).toBeUndefined();
});

describe("demo sorting and comparing", () => {
  it("sorts by lowest price per meal and by name", () => {
    const perMeal = sortDemoKitchens(demoKitchensFor(), "per_meal").map(lowestPerMealCents);
    expect(perMeal).toEqual([...perMeal].sort((a, b) => a - b));
    const names = sortDemoKitchens(demoKitchensFor(), "name").map((k) => k.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("reads up to three known kitchens from a compare link, ignoring repeats and unknowns", () => {
    expect(compareSelection(undefined)).toEqual([]);
    expect(compareSelection("ladner-lunchbox,nope,ladner-lunchbox").map((k) => k.slug)).toEqual([
      "ladner-lunchbox",
    ]);
    const all = DEMO_KITCHENS.map((k) => k.slug);
    expect(compareSelection([all.slice(0, 2).join(","), ...all.slice(2, 5)])).toHaveLength(3);
  });
});
