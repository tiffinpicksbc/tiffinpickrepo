import { describe, expect, it } from "vitest";
import { percent, rangeDays } from "./metrics";

describe("metrics helpers", () => {
  it("accepts only the offered ranges", () => {
    expect(rangeDays("7")).toBe(7);
    expect(rangeDays("90")).toBe(90);
    expect(rangeDays("365")).toBe(30);
    expect(rangeDays(undefined)).toBe(30);
  });

  it("formats rates and avoids dividing by zero", () => {
    expect(percent(9, 10)).toBe("90%");
    expect(percent(2, 3)).toBe("67%");
    expect(percent(0, 0)).toBe("–");
  });
});
