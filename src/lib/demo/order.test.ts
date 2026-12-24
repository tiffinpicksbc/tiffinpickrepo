import { describe, expect, it } from "vitest";
import { customerReceipt } from "@/lib/marketplace/receipts";
import { DEMO_DELIVERY_FEE_CENTS, demoChoices, demoFirstDays, demoOrder } from "./order";
import { DEMO_KITCHENS } from "./kitchens";

const monFri = DEMO_KITCHENS.find((k) => k.days === "Mon–Fri")!;
const monSat = DEMO_KITCHENS.find((k) => k.days === "Mon–Sat")!;
// Thursday 24 Dec 2026, 10:00 in Vancouver.
const thu = new Date("2026-12-24T18:00:00Z");

describe("demoFirstDays", () => {
  it("starts two days out and skips days the kitchen doesn't deliver", () => {
    expect(demoFirstDays(monFri, thu)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30"]);
    expect(demoFirstDays(monSat, thu)).toEqual(["2026-12-26", "2026-12-28", "2026-12-29"]);
  });
  it("uses the Vancouver date, not UTC", () => {
    // Late on Wednesday 23 Dec in Vancouver (UTC-7 or UTC-8) is already Thursday in UTC.
    expect(demoFirstDays(monSat, new Date("2026-12-24T06:30:00Z"))[0]).toBe("2026-12-25");
  });
});

describe("demoOrder", () => {
  it("adds delivery per meal, and the real receipt adds it up", () => {
    const choice = demoChoices(monFri)[1];
    const order = demoOrder(monFri, choice, thu);
    expect(order.total_cents).toBe(choice.priceCents + DEMO_DELIVERY_FEE_CENTS * choice.meals);
    const r = customerReceipt(order);
    expect(r.items.map((l) => l.label)).toEqual([choice.name, "Delivery"]);
    expect(r.total.cents).toBe(order.total_cents);
  });
  it("offers the trial first, then each plan", () => {
    expect(demoChoices(monFri).map((c) => c.key)).toEqual(["trial", "0", "1"]);
  });
});
