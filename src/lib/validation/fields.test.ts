import { describe, expect, it } from "vitest";
import { toE164 } from "./fields";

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
