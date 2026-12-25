import { describe, expect, it } from "vitest";
import {
  andList,
  cardOpensSoon,
  citiesOpeningSoon,
  clockLabel,
  filterKitchens,
  type LiveKitchen,
  pickForCompare,
  priceBounds,
  priceParam,
  sortKitchens,
  weekdaysLabel,
  windowLabel,
} from "./listing";

const kitchen = (over: Partial<LiveKitchen>): LiveKitchen => ({
  slug: "a",
  business_name: "A",
  base_city: "surrey",
  about: null,
  cities: ["surrey"],
  weekdays: [1, 2, 3, 4, 5],
  diets: ["veg"],
  allergens_contains: [],
  allergens_may_contain: [],
  trial_price_cents: 1200,
  lowest_per_meal_cents: 1200,
  delivery_fee_cents: 0,
  min_order_cents: 0,
  dish_names: ["Dal"],
  styles: ["indian"],
  ...over,
});

const surreyBoth = kitchen({
  slug: "both",
  business_name: "Both",
  diets: ["non_veg", "veg"],
  lowest_per_meal_cents: 1400,
});
const burnabyVeg = kitchen({
  slug: "veg",
  business_name: "Veg",
  cities: ["burnaby", "vancouver"],
  weekdays: [6],
  allergens_may_contain: ["peanuts"],
  trial_price_cents: null,
  lowest_per_meal_cents: 1100,
});
const all = [surreyBoth, burnabyVeg];

describe("filters", () => {
  it("narrow by city, every diet, allergens to avoid, price, day and trial", () => {
    expect(filterKitchens(all, { city: "vancouver" })).toEqual([burnabyVeg]);
    expect(filterKitchens(all, { diets: ["veg", "non_veg"] })).toEqual([surreyBoth]);
    expect(filterKitchens(all, { avoid: ["peanuts"] })).toEqual([surreyBoth]);
    expect(filterKitchens(all, { maxPerMealCents: 1200 })).toEqual([burnabyVeg]);
    expect(filterKitchens(all, { minPerMealCents: 1200 })).toEqual([surreyBoth]);
    expect(filterKitchens(all, { minPerMealCents: 1100, maxPerMealCents: 1400 })).toEqual(all);
    expect(filterKitchens(all, { weekday: 6 })).toEqual([burnabyVeg]);
    expect(filterKitchens(all, { trialOnly: true })).toEqual([surreyBoth]);
    expect(filterKitchens(all, {})).toEqual(all);
  });

  it("by meal style: any style asked for, on any of the kitchen's plans", () => {
    const protein = kitchen({ slug: "protein", styles: ["balanced", "high_protein"] });
    const list = [surreyBoth, protein];
    expect(filterKitchens(list, { styles: ["high_protein"] })).toEqual([protein]);
    expect(filterKitchens(list, { styles: ["indian", "balanced"] })).toEqual(list);
    expect(filterKitchens(list, { styles: [] })).toEqual(list);
  });
});

describe("sorting", () => {
  it("puts the cheapest per meal first, kitchens without a trial last on trial price", () => {
    expect(sortKitchens(all, "per_meal").map((k) => k.slug)).toEqual(["veg", "both"]);
    expect(sortKitchens(all, "trial").map((k) => k.slug)).toEqual(["both", "veg"]);
    expect(sortKitchens(all, "name").map((k) => k.slug)).toEqual(["both", "veg"]);
  });
});

describe("compare links", () => {
  it("keep up to three known kitchens in order, without repeats", () => {
    const c = kitchen({ slug: "c" });
    const d = kitchen({ slug: "d" });
    expect(pickForCompare([...all, c, d], "veg,nope,veg,both,c,d").map((k) => k.slug)).toEqual([
      "veg",
      "both",
      "c",
    ]);
    expect(pickForCompare(all, ["both", "veg"]).map((k) => k.slug)).toEqual(["both", "veg"]);
    expect(pickForCompare(all, undefined)).toEqual([]);
  });
});

describe("labels", () => {
  it("describe days and windows in plain words", () => {
    expect(weekdaysLabel([1, 2, 3, 4, 5])).toBe("Mon–Fri");
    expect(weekdaysLabel([1, 3, 5])).toBe("Mon, Wed, Fri");
    expect(weekdaysLabel([1, 2, 3, 6])).toBe("Mon–Wed, Sat");
    expect(weekdaysLabel([6, 7])).toBe("Sat, Sun");
    expect(clockLabel("11:30")).toBe("11:30 am");
    expect(clockLabel("13:05")).toBe("1:05 pm");
    expect(clockLabel("00:15")).toBe("12:15 am");
    expect(windowLabel([{ start: "11:30", end: "13:30" }])).toBe("11:30 am–1:30 pm");
    expect(
      windowLabel([
        { start: "11:30", end: "13:30" },
        { start: "12:00", end: "13:30" },
      ]),
    ).toBe("Varies by day");
  });
});

describe("cities where ordering is open", () => {
  it("lists a kitchen's cities that are not open yet, in order", () => {
    expect(citiesOpeningSoon(["surrey", "delta", "langley_city"], ["delta"])).toEqual([
      "surrey",
      "langley_city",
    ]);
    expect(citiesOpeningSoon(["surrey"], ["surrey", "delta"])).toEqual([]);
  });

  it("marks a card only when no city is picked and the kitchen reaches no open city", () => {
    expect(cardOpensSoon(["surrey", "delta"], [])).toBe(true);
    expect(cardOpensSoon(["surrey", "delta"], ["delta"])).toBe(false);
    expect(cardOpensSoon(["surrey"], [], "surrey")).toBe(false);
  });

  it("joins names in plain English", () => {
    expect(andList([])).toBe("");
    expect(andList(["Surrey"])).toBe("Surrey");
    expect(andList(["Surrey", "Delta"])).toBe("Surrey and Delta");
    expect(andList(["Surrey", "Delta", "Burnaby"])).toBe("Surrey, Delta and Burnaby");
  });
});

describe("price range", () => {
  it("runs from the cheapest to the dearest meal, in whole dollars", () => {
    expect(priceBounds(all)).toEqual({ low: 1100, high: 1400 });
    expect(priceBounds([kitchen({ lowest_per_meal_cents: 1150 })])).toEqual({ low: 1100, high: 1200 });
    expect(priceBounds([])).toEqual({ low: 0, high: 0 });
  });

  it("takes whole dollars inside the range and drops a handle left at its end", () => {
    const b = { low: 900, high: 1800 };
    expect(priceParam("1200", b, "max")).toBe(1200);
    expect(priceParam("1800", b, "max")).toBeUndefined();
    expect(priceParam("900", b, "min")).toBeUndefined();
    expect(priceParam("1000", b, "min")).toBe(1000);
    for (const bad of ["1250", "-100", "abc", "", undefined, "99999999"]) {
      expect(priceParam(bad, b, "max")).toBeUndefined();
    }
  });
});
