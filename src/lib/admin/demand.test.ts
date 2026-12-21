import { describe, expect, it } from "vitest";
import { customersInAreas, toCityValue } from "./demand";

const byCity = [
  { city: "surrey", students: 10 },
  { city: "delta", students: 4 },
  { city: "vancouver", students: 7 },
];

describe("toCityValue", () => {
  it("accepts city values, full labels and short labels", () => {
    expect(toCityValue("surrey")).toBe("surrey");
    expect(toCityValue(" Surrey ")).toBe("surrey");
    expect(toCityValue("Delta (Ladner, Tsawwassen, North Delta)")).toBe("delta");
    expect(toCityValue("langley (township)")).toBe("langley_township");
  });

  it("ignores anything that is not a service-area city", () => {
    expect(toCityValue("V3W")).toBeUndefined();
    expect(toCityValue("Seattle")).toBeUndefined();
  });
});

describe("customersInAreas", () => {
  it("adds up customers in each delivery city once", () => {
    expect(customersInAreas(["surrey", "delta", "Surrey"], byCity)).toBe(14);
  });

  it("is zero when no city matches", () => {
    expect(customersInAreas(["richmond", "V3W"], byCity)).toBe(0);
    expect(customersInAreas([], byCity)).toBe(0);
  });
});
