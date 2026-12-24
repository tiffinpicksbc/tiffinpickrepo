import { describe, expect, it } from "vitest";
import { exactEmailPattern } from "./email-match";

describe("exactEmailPattern", () => {
  it("escapes the characters ilike treats as wildcards", () => {
    expect(exactEmailPattern("a_b%c\\d@example.com")).toBe("a\\_b\\%c\\\\d@example.com");
    expect(exactEmailPattern("priya@example.com")).toBe("priya@example.com");
  });
});
