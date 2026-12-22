import { describe, expect, it } from "vitest";
import { cityOrderingSchema } from "./cities";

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
    expect(cityOrderingSchema.safeParse({ city: "toronto", open: "true" }).success).toBe(false);
    expect(cityOrderingSchema.safeParse({ city: "surrey", open: "yes" }).success).toBe(false);
  });
});
