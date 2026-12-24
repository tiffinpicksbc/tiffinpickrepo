import { describe, expect, it } from "vitest";
import { finderHref, maxChoice, parseFinder, wordsFinder, type FinderCity } from "@/lib/tiffy/finder";

const cities: FinderCity[] = [
  { value: "surrey", label: "Surrey" },
  { value: "vancouver", label: "Vancouver" },
  { value: "north_vancouver", label: "North Vancouver" },
  { value: "burnaby", label: "Burnaby" },
];

describe("What should I eat?", () => {
  it("keeps only our own values from Tiffy's answer", () => {
    const c = parseFinder(
      {
        city: "surrey",
        diets: ["veg", "keto"],
        avoid: ["peanuts", "gluten"],
        styles: ["high_protein", "spicy"],
        max_dollars_per_meal: 14,
        weekday: "Monday",
        trial: true,
      },
      cities,
    )!;
    expect(c).toEqual({
      city: "surrey",
      diets: ["veg"],
      avoid: ["peanuts"],
      styles: ["high_protein"],
      max: "1200",
      day: 1,
      trial: true,
    });
    expect(parseFinder({ city: "toronto" }, cities)!.city).toBeUndefined();
    expect(parseFinder({ city: "burnaby", avoid: "milk", max_dollars_per_meal: null }, cities)).toMatchObject(
      {
        city: "burnaby",
        avoid: ["milk"],
        max: undefined,
      },
    );
    expect(parseFinder("nonsense", cities)).toBeNull();
  });

  it("picks the tightest price the budget allows", () => {
    expect(maxChoice(25)).toBe("2000");
    expect(maxChoice(15)).toBe("1500");
    expect(maxChoice(9)).toBe("1200");
    expect(maxChoice(undefined)).toBeUndefined();
  });

  it("matches plain words when Tiffy can't help", () => {
    expect(wordsFinder("Veg high protein meals in North Vancouver, no nuts, under $16", cities)).toEqual({
      city: "north_vancouver",
      diets: ["veg"],
      avoid: ["peanuts", "tree_nuts"],
      styles: ["high_protein"],
      max: "1500",
      day: undefined,
      trial: false,
    });
    expect(
      wordsFinder("non-veg chicken tiffin Surrey, want to try one meal on friday", cities),
    ).toMatchObject({
      city: "surrey",
      diets: ["non_veg"],
      trial: true,
      day: 5,
    });
    expect(wordsFinder("no onion no garlic, dairy free", cities)).toMatchObject({
      diets: ["jain"],
      avoid: ["milk"],
    });
  });

  it("knows campuses", () => {
    expect(wordsFinder("high protein near SFU", cities).city).toBe("burnaby");
    expect(wordsFinder("KPU Surrey student, veg", cities).city).toBe("surrey");
    expect(wordsFinder("at UBC", cities).city).toBeUndefined();
  });

  it("opens browse with the filters", () => {
    expect(
      finderHref(
        { city: "surrey", diets: ["veg"], avoid: ["milk"], styles: [], max: "1500", day: 2, trial: true },
        "tiffy",
      ),
    ).toBe("/kitchens?city=surrey&diet=veg&avoid=milk&max=1500&day=2&trial=1&asked=tiffy");
  });
});
