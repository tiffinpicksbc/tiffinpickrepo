import { describe, expect, it } from "vitest";
import {
  addDays,
  sameAddressStops,
  clockLabel,
  dayLoads,
  declineSchema,
  directionsUrl,
  dispatchSchema,
  failSchema,
  groupByCity,
  kitchenEarnsCents,
  phoneLabel,
  pickDate,
  shortDate,
  telHref,
} from "./kitchen-orders";

const id = "00000000-0000-4000-8000-000000000001";

describe("kitchen orders helpers", () => {
  it("the kitchen earns the total less commission", () => {
    expect(kitchenEarnsCents({ total_cents: 8000, commission_cents: 975 })).toBe(7025);
  });

  it("dates and times read plainly", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-14", -1)).toBe("2027-03-13");
    expect(shortDate("2026-12-23")).toBe("Wed, Dec 23");
    expect(clockLabel("11:30:00")).toBe("11:30 am");
    expect(clockLabel("12:05")).toBe("12:05 pm");
    expect(clockLabel("00:15")).toBe("12:15 am");
    expect(pickDate("2027-01-04", "x")).toBe("2027-01-04");
    expect(pickDate("2027-02-30", "x")).toBe("x");
    expect(pickDate(["2027-01-04"], "x")).toBe("x");
  });

  it("builds a map search link and a phone link without anything else", () => {
    expect(directionsUrl("456 Fraser Hwy #2", "surrey")).toBe(
      "https://www.google.com/maps/search/?api=1&query=456%20Fraser%20Hwy%20%232%2C%20Surrey%2C%20BC",
    );
    expect(directionsUrl("456 Fraser Hwy, Surrey", "surrey")).toBe(
      "https://www.google.com/maps/search/?api=1&query=456%20Fraser%20Hwy%2C%20Surrey%2C%20BC",
    );
    expect(telHref("+16045550199")).toBe("tel:+16045550199");
    expect(phoneLabel("+16045550199")).toBe("604-555-0199");
  });

  it("groups deliveries by city, cities in order", () => {
    const groups = groupByCity([
      { city: "surrey", n: 1 },
      { city: "burnaby", n: 2 },
      { city: "surrey", n: 3 },
    ]);
    expect(groups).toEqual([
      { city: "burnaby", rows: [{ city: "burnaby", n: 2 }] },
      {
        city: "surrey",
        rows: [
          { city: "surrey", n: 1 },
          { city: "surrey", n: 3 },
        ],
      },
    ]);
  });
});

describe("day loads", () => {
  const deliveries = [
    { deliver_on: "2027-01-04", order_id: "a" },
    { deliver_on: "2027-01-04", order_id: "b" },
    { deliver_on: "2027-01-05", order_id: "a" },
  ];

  it("counts meals and orders against capacity", () => {
    const loads = dayLoads({
      from: "2027-01-04",
      days: 3,
      deliveries,
      capacity: 2,
      orderLimit: null,
      newKitchenUntil: null,
    });
    expect(loads).toEqual([
      { date: "2027-01-04", meals: 2, orders: 2, capacity: 2, orderLimit: null, full: true },
      { date: "2027-01-05", meals: 1, orders: 1, capacity: 2, orderLimit: null, full: false },
      { date: "2027-01-06", meals: 0, orders: 0, capacity: 2, orderLimit: null, full: false },
    ]);
  });

  it("applies the new-kitchen order limit only before the period ends", () => {
    const loads = dayLoads({
      from: "2027-01-04",
      days: 2,
      deliveries,
      capacity: null,
      orderLimit: 1,
      newKitchenUntil: "2027-01-05",
    });
    expect(loads.map((l) => [l.orderLimit, l.full])).toEqual([
      [1, true],
      [null, false],
    ]);
  });
});

describe("validation", () => {
  it("declining and failing need a short reason", () => {
    expect(declineSchema.safeParse({ orderId: id, reason: " no " }).success).toBe(false);
    expect(declineSchema.safeParse({ orderId: id, reason: "Fully booked" }).data?.reason).toBe(
      "Fully booked",
    );
    expect(failSchema.safeParse({ deliveryId: id, reason: "x".repeat(301) }).success).toBe(false);
    expect(declineSchema.safeParse({ orderId: "nope", reason: "Fully booked" }).success).toBe(false);
  });

  it("dispatch needs a name and a window that ends after it starts", () => {
    const ok = { deliveryId: id, courier: " Raj ", etaFrom: "11:30", etaTo: "13:30:00" };
    expect(dispatchSchema.safeParse(ok).data?.courier).toBe("Raj");
    expect(dispatchSchema.safeParse({ ...ok, courier: "  " }).success).toBe(false);
    const backwards = dispatchSchema.safeParse({ ...ok, etaFrom: "13:30", etaTo: "13:00" });
    expect(backwards.error?.issues[0].path).toEqual(["etaTo"]);
    expect(dispatchSchema.safeParse({ ...ok, etaFrom: "25:00" }).success).toBe(false);
  });
});

describe("sameAddressStops", () => {
  const meal = (id: string, address: string, city = "surrey") => ({ id, address, city });

  it("puts meals to the same address together, ignoring case, spacing and punctuation", () => {
    const stops = sameAddressStops([
      meal("a", "12 Main St., Unit 3"),
      meal("b", "40 King George Blvd"),
      meal("c", "12  main st unit 3"),
      meal("d", "12 Main St, Unit 3", "delta"),
    ]);
    expect(stops.map((s) => [s.row.id, s.stop, s.ofStop, s.inStop])).toEqual([
      ["a", 1, 1, 2],
      ["c", 1, 2, 2],
      ["b", 2, 1, 1],
      ["d", 3, 1, 1],
    ]);
  });

  it("keeps different units apart", () => {
    expect(
      sameAddressStops([meal("a", "12 Main St Unit 3"), meal("b", "12 Main St Unit 4")]).map((s) => s.stop),
    ).toEqual([1, 2]);
  });
});
