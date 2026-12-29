import { describe, expect, it } from "vitest";
import { kitchensHref, whereLabel } from "./where";

describe("where a customer signed up", () => {
  it("names the city, or the town when it is outside our cities", () => {
    expect(whereLabel({ city: "surrey", town: "Newton" })).toBe("Surrey");
    expect(whereLabel({ city: null, town: "Kamloops" })).toBe("Kamloops");
    expect(whereLabel({ city: null, town: null })).toBeNull();
  });

  it("links to the kitchens for the city and the town", () => {
    expect(kitchensHref({ city: "delta", town: "Ladner" })).toBe("/kitchens?city=delta&town=Ladner");
    expect(kitchensHref({ city: null, town: "Salt Spring" })).toBe("/kitchens?town=Salt+Spring");
  });
});
