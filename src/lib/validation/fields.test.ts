import { describe, expect, it } from "vitest";
import { toE164, toPostalPrefix } from "./fields";

describe("toPostalPrefix", () => {
  it.each([
    ["V3W 1A1", "V3W"],
    ["v6t1z4", "V6T"],
    ["  v2s ", "V2S"],
    ["V3W", "V3W"],
  ])("keeps only the first 3 characters of %s", (input, expected) => {
    expect(toPostalPrefix(input)).toBe(expected);
  });

  it.each(["", "12345", "V3", "D3W", "VVV 1A1", "V3W 1A", "W1A 1A1"])("rejects %j", (input) => {
    expect(toPostalPrefix(input)).toBeNull();
  });
});

describe("toE164", () => {
  it.each([
    ["604-555-0199", "+16045550199"],
    ["(778) 555 0199", "+17785550199"],
    ["+1 604 555 0199", "+16045550199"],
  ])("normalises %s", (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each(["555-0199", "2 604 555 0199", "abc"])("rejects %s", (input) => {
    expect(toE164(input)).toBeNull();
  });
});
