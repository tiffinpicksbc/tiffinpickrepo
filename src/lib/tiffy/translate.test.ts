import { describe, expect, it } from "vitest";
import { isTranslateLang, tidyPageText, translatable, MAX_TRANSLATE_CHARS } from "@/lib/tiffy/translate";

describe("which kitchen pages Tiffy may translate", () => {
  it("translates pages without customers' details", () => {
    for (const path of ["/kitchen", "/kitchen/menu", "/kitchen/plans", "/kitchen/delivery", "/kitchen/gst"]) {
      expect(translatable(path)).toBe(true);
    }
  });

  it("never pages with customers' names, addresses or phones, the contract, or the agreement step", () => {
    for (const path of ["/kitchen/orders", "/kitchen/deliveries", "/kitchen/problems", "/kitchen/contract"]) {
      expect(translatable(path)).toBe(false);
    }
    expect(translatable("/kitchen", "terms")).toBe(false);
    expect(translatable("/kitchen", "details")).toBe(true);
    expect(translatable("/kitchens")).toBe(false);
    expect(translatable("/kitchen/menu/../orders")).toBe(false);
  });

  it("knows only Punjabi, Hindi and Gujarati", () => {
    expect(["pa", "hi", "gu"].every(isTranslateLang)).toBe(true);
    expect(isTranslateLang("fr")).toBe(false);
  });

  it("tidies the page text and cuts it to the limit", () => {
    expect(tidyPageText("  Menu \n\n\n  Add   a dish  ")).toBe("Menu\nAdd a dish");
    expect(tidyPageText("x".repeat(MAX_TRANSLATE_CHARS + 50))).toHaveLength(MAX_TRANSLATE_CHARS);
  });
});
