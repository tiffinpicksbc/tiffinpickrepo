import { describe, expect, it } from "vitest";
import { gstLabel, gstSettingsSchema, normalizeGstNumber, rateLabel } from "./gst";

describe("GST settings", () => {
  it("accepts a GST number written with spaces, dashes or lower case", () => {
    expect(normalizeGstNumber(" 123 456 789-rt-0001 ")).toBe("123456789RT0001");
    const r = gstSettingsSchema.safeParse({ chargesGst: true, gstNumber: "123456789 rt 0001" });
    expect(r.success && r.data.gstNumber).toBe("123456789RT0001");
  });

  it("refuses a business number without its RT account, or a wrong length", () => {
    for (const n of ["123456789", "12345678RT0001", "123456789RC0001", "123456789RT001"])
      expect(gstSettingsSchema.safeParse({ chargesGst: false, gstNumber: n }).success).toBe(false);
  });

  it("needs a number to charge GST, but a number may be saved with GST off", () => {
    expect(gstSettingsSchema.safeParse({ chargesGst: true, gstNumber: "" }).success).toBe(false);
    expect(gstSettingsSchema.safeParse({ chargesGst: false, gstNumber: "" }).success).toBe(true);
    expect(gstSettingsSchema.safeParse({ chargesGst: false, gstNumber: "123456789RT0001" }).success).toBe(
      true,
    );
  });

  it("labels the rate", () => {
    expect(rateLabel(500)).toBe("5%");
    expect(rateLabel(450)).toBe("4.5%");
    expect(gstLabel(500)).toBe("GST (5%)");
    expect(gstLabel(null)).toBe("GST");
  });
});
