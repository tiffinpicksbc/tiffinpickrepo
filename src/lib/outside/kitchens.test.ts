import { describe, expect, it } from "vitest";
import { BUILT_IN_CITIES as CITIES } from "@/lib/constants/cities";
import {
  citiesFor,
  deliversHere,
  fromPrice,
  outsideRows,
  planLabel,
  priceChanges,
  tidyPhone,
  tidyWebsite,
  type OutsidePlan,
} from "./kitchens";

// Made-up kitchens in the shape of Clever Puffin's list; never real businesses.
const sample = {
  id: "sample-tiffin-surrey",
  name: "  Sample   Tiffin ",
  town: "Surrey",
  province: "BC",
  phone: "(604) 555-0142",
  page: "https://sample-tiffin.example/",
  deliversTo: ["Guildford", "Langley", "North Vancouver", "Kamloops"],
  delivery: "Free delivery",
  note: null,
  plans: [
    {
      per: "day",
      name: "Trial",
      price: 15,
      currency: "CAD",
      food: "veg",
      box: "Dal, sabji, 4 rotis",
      meals: 1,
      days: null,
    },
    {
      per: "month",
      name: "Monthly",
      price: 220.5,
      currency: "CAD",
      food: "veg",
      box: null,
      meals: 24,
      days: 6,
    },
    { per: "month", name: "Broken", price: -3 },
  ],
  from: "read by hand",
  checked: "2026-12-31",
};

describe("outside kitchens", () => {
  it("maps place names to our cities, both Langleys and both North Vancouvers included", () => {
    expect(citiesFor("Guildford", CITIES)).toEqual(["surrey"]);
    expect(citiesFor("Langley", CITIES)).toEqual(["langley_city", "langley_township"]);
    expect(citiesFor("North Vancouver", CITIES)).toEqual([
      "north_vancouver_city",
      "north_vancouver_district",
    ]);
    expect(citiesFor("Kamloops", CITIES)).toEqual([]);
  });

  it("reads the list into rows, leaving out bad entries, other provinces and repeats", () => {
    const { rows, skipped } = outsideRows(
      {
        kitchens: [
          sample,
          sample,
          { ...sample, id: "sample-ontario", province: "ON" },
          { id: "Bad ID!", name: "x" },
          {
            ...sample,
            id: "sample-pickup",
            deliversTo: [],
            town: "Abbotsford",
            page: "javascript:alert(1)",
            phone: "123",
          },
        ],
      },
      CITIES,
    );
    expect(skipped).toBe(3);
    expect(rows).toHaveLength(2);
    const [a, b] = rows;
    expect(a).toMatchObject({
      id: "sample-tiffin-surrey",
      name: "Sample Tiffin",
      city: "surrey",
      phone: "604-555-0142",
      website: "https://sample-tiffin.example/",
      serves: [
        "langley_city",
        "langley_township",
        "north_vancouver_city",
        "north_vancouver_district",
        "surrey",
      ],
      towns: ["guildford", "kamloops", "langley", "north vancouver"],
      checked_on: "2026-12-31",
    });
    expect(a.plans).toHaveLength(2);
    expect(a.plans[1].price_cents).toBe(22050);
    // no delivery towns named: their own town counts; a bad website or phone is dropped
    expect(b).toMatchObject({ serves: ["abbotsford"], towns: ["abbotsford"], website: null, phone: null });
    expect(() => outsideRows({ nope: 1 }, CITIES)).toThrow();
  });

  it("shows a kitchen only where it says it delivers", () => {
    const k = { serves: ["surrey"], towns: ["guildford", "kamloops"] };
    expect(deliversHere(k, { city: "surrey" })).toBe(true);
    expect(deliversHere(k, { city: "burnaby" })).toBe(false);
    expect(deliversHere(k, { town: "Kamloops" })).toBe(true);
    expect(deliversHere(k, { town: "Kelowna" })).toBe(false);
    expect(deliversHere(k, {})).toBe(false);
  });

  it("writes prices in plain words", () => {
    const plans = outsideRows({ kitchens: [sample] }, CITIES).rows[0].plans;
    expect(planLabel(plans[0])).toBe("Trial: $15 a day (1 meal, Dal, sabji, 4 rotis)");
    expect(planLabel(plans[1])).toBe("Monthly: $220.50 a month (24 meals)");
    expect(fromPrice(plans)).toBe("From $15 a day");
    expect(fromPrice([])).toBeNull();
    expect(tidyPhone("+1 778 555 0199")).toBe("778-555-0199");
    expect(tidyWebsite("ftp://x.example")).toBeNull();
  });

  it("finds price changes, and none the first time a kitchen is seen", () => {
    const plan = (name: string, cents: number): OutsidePlan => ({
      name,
      per: "month",
      price_cents: cents,
      food: null,
      box: null,
      meals: 20,
      days: null,
    });
    expect(priceChanges([], [plan("A", 100)])).toEqual([]);
    expect(priceChanges([plan("A", 10000)], [plan("A", 10000)])).toEqual([]);
    expect(priceChanges([plan("A", 10000), plan("B", 5000)], [plan("A", 12000), plan("C", 3000)])).toEqual([
      "A: $120 a month (20 meals), was $100 a month",
      "New: C: $30 a month (20 meals)",
      "No longer listed: B: $50 a month (20 meals)",
    ]);
  });
});
