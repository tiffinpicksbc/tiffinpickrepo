import { describe, expect, it } from "vitest";
import {
  commissionCents,
  describePayouts,
  formatBps,
  kitchenTermsSchema,
  percentToBps,
  platformTermsSchema,
} from "./terms";

describe("commission rates", () => {
  it("convert percentages to basis points and back", () => {
    expect(percentToBps("15")).toBe(1500);
    expect(percentToBps(" 12.5 % ")).toBe(1250);
    expect(percentToBps("0")).toBe(0);
    expect(percentToBps("50")).toBe(5000);
    expect(formatBps(1500)).toBe("15%");
    expect(formatBps(1250)).toBe("12.5%");
    expect(formatBps(1234)).toBe("12.34%");
  });

  it("reject anything that is not 0 to 50 with at most two decimals", () => {
    for (const bad of ["", "abc", "-5", "50.01", "51", "100", "12.345", "1e1", "15.", ".5"]) {
      expect(percentToBps(bad), bad).toBeNull();
    }
  });

  it("round commission to the nearest cent", () => {
    expect(commissionCents(10000, 1500)).toBe(1500);
    expect(commissionCents(1299, 1500)).toBe(195); // 194.85
    expect(commissionCents(1299, 0)).toBe(0);
  });
});

describe("payout schedules", () => {
  it("read naturally", () => {
    expect(describePayouts("weekly", 1)).toBe("Weekly on Monday");
    expect(describePayouts("biweekly", 5)).toBe("Every two weeks on Friday");
    expect(describePayouts("monthly", 1)).toBe("Monthly, first Monday");
  });
});

describe("terms forms", () => {
  it("parse platform defaults", () => {
    expect(
      platformTermsSchema.parse({ commission: "15", payoutFrequency: "weekly", payoutWeekday: "1" }),
    ).toEqual({ commission: 1500, payoutFrequency: "weekly", payoutWeekday: 1 });
    expect(
      platformTermsSchema.safeParse({ commission: "60", payoutFrequency: "weekly", payoutWeekday: "1" })
        .success,
    ).toBe(false);
    expect(
      platformTermsSchema.safeParse({ commission: "15", payoutFrequency: "daily", payoutWeekday: "1" })
        .success,
    ).toBe(false);
    expect(
      platformTermsSchema.safeParse({ commission: "15", payoutFrequency: "weekly", payoutWeekday: "8" })
        .success,
    ).toBe(false);
  });

  it("turn blank kitchen fields into 'use the default'", () => {
    const id = "6a1f6f0e-2a1b-4c3d-8e9f-0a1b2c3d4e5f";
    expect(
      kitchenTermsSchema.parse({
        vendorId: id,
        commission: "",
        payoutFrequency: "default",
        payoutWeekday: "default",
        note: " ",
      }),
    ).toEqual({ vendorId: id, commission: null, payoutFrequency: null, payoutWeekday: null, note: null });
    expect(
      kitchenTermsSchema.parse({
        vendorId: id,
        commission: "10",
        payoutFrequency: "monthly",
        payoutWeekday: "3",
        note: "Launch offer",
      }),
    ).toEqual({
      vendorId: id,
      commission: 1000,
      payoutFrequency: "monthly",
      payoutWeekday: 3,
      note: "Launch offer",
    });
    expect(
      kitchenTermsSchema.safeParse({
        vendorId: "nope",
        commission: "",
        payoutFrequency: "default",
        payoutWeekday: "default",
        note: "",
      }).success,
    ).toBe(false);
  });
});
