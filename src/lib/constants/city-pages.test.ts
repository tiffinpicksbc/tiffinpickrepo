import { describe, expect, it } from "vitest";
import { CITIES, cityAreas, cityFromSlug, citySlug, shortCityLabel } from "./cities";

describe("city page helpers", () => {
  it("turn every city into a unique slug and back", () => {
    const slugs = CITIES.map((c) => citySlug(c.value));
    expect(new Set(slugs).size).toBe(CITIES.length);
    for (const c of CITIES) expect(cityFromSlug(citySlug(c.value))?.value).toBe(c.value);
    for (const s of slugs) expect(s).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
    expect(cityFromSlug("seattle")).toBeUndefined();
  });

  it("list neighbourhoods named in the label", () => {
    expect(cityAreas("surrey")).toEqual(["Cloverdale", "Newton", "Fleetwood"]);
    expect(cityAreas("delta")).toEqual(["Ladner", "Tsawwassen", "North Delta"]);
    expect(cityAreas("langley_township")).toEqual(["Willoughby", "Walnut Grove", "Aldergrove"]);
    expect(cityAreas("burnaby")).toEqual([]);
    expect(cityAreas("langley_city")).toEqual([]);
  });
});

describe("cities admins add", () => {
  it("read back as their name and get a page", () => {
    expect(shortCityLabel("salt_spring_island")).toBe("Salt Spring Island");
    expect(shortCityLabel("delta")).toBe("Delta");
    const added = {
      value: "squamish",
      label: "Squamish",
      short: "Squamish",
      region: "metro_vancouver" as const,
    };
    expect(cityFromSlug("squamish", [added])?.label).toBe("Squamish");
  });
});
