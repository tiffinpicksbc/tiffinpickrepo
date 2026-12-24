import { describe, expect, it } from "vitest";
import { cleanSummary, reviewsForSummary } from "@/lib/tiffy/reviews";

describe("Tiffy's review summaries", () => {
  it("sends review words without contact details", () => {
    expect(reviewsForSummary(["Great dal!  Call me 604-555-0100", "", "Late twice, write a@b.ca"])).toBe(
      "- Great dal! Call me\n- Late twice, write",
    );
  });

  it("never shows a summary about safety, health, permits or allergies", () => {
    expect(
      cleanSummary('"Customers love the dal and generous portions, though delivery is sometimes late."'),
    ).toBe("Customers love the dal and generous portions, though delivery is sometimes late.");
    for (const bad of [
      "Customers say the kitchen is very clean and hygienic.",
      "Food is safe for people with nut allergies.",
      "A permit-checked kitchen with tasty food.",
      "Healthy meals that customers enjoy.",
      "ok",
    ]) {
      expect(cleanSummary(bad)).toBeNull();
    }
  });
});
