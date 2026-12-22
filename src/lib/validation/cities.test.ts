import { describe, expect, it } from "vitest";
import { cityOrderingSchema, newCitySchema } from "./cities";

describe("city ordering switch", () => {
  it("accepts a service city and an on/off value", () => {
    expect(cityOrderingSchema.parse({ city: "surrey", open: "true" })).toEqual({
      city: "surrey",
      open: true,
    });
    expect(cityOrderingSchema.parse({ city: "delta", open: "false" })).toEqual({
      city: "delta",
      open: false,
    });
  });

  it("refuses other cities and values", () => {
    expect(cityOrderingSchema.safeParse({ city: "Toronto!", open: "true" }).success).toBe(false);
    expect(cityOrderingSchema.safeParse({ city: "surrey", open: "yes" }).success).toBe(false);
  });
});

// The schemas check a city value's shape; the server checks it is on the list (isServiceCity, foreign keys).
describe("new city", () => {
  it("takes a name, a region and the permit authority", () => {
    expect(
      newCitySchema.parse({ label: " Squamish ", region: "metro_vancouver", healthAuthority: "vch" }),
    ).toEqual({
      label: "Squamish",
      region: "metro_vancouver",
      healthAuthority: "vch",
    });
  });

  it("refuses names without a letter first, other regions and authorities", () => {
    expect(
      newCitySchema.safeParse({ label: "1st", region: "metro_vancouver", healthAuthority: "vch" }).success,
    ).toBe(false);
    expect(
      newCitySchema.safeParse({ label: "Kamloops", region: "interior", healthAuthority: "vch" }).success,
    ).toBe(false);
    expect(
      newCitySchema.safeParse({ label: "Kamloops", region: "fraser_valley", healthAuthority: "interior" })
        .success,
    ).toBe(false);
  });
});
