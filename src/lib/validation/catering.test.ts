import { describe, expect, it } from "vitest";
import {
  acceptQuoteSchema,
  cateringQuoteSchema,
  cateringRequestSchema,
  eventDateLabel,
  timeLabel,
} from "./catering";

const REQUEST = {
  city: "surrey",
  eventOn: "2027-02-13",
  deliverAt: "18:00",
  guests: "40",
  diets: ["veg", "jain"],
  budget: "800",
  details: "Birthday dinner",
};

describe("catering forms", () => {
  it("reads a request, with an optional budget in dollars", () => {
    expect(cateringRequestSchema.parse(REQUEST)).toMatchObject({ guests: 40, budget: 80000 });
    expect(cateringRequestSchema.parse({ ...REQUEST, budget: "" }).budget).toBeNull();
    expect(cateringRequestSchema.parse({ ...REQUEST, diets: undefined }).diets).toEqual([]);
  });

  it("refuses small events, unknown cities and diets, and odd times", () => {
    for (const bad of [
      { guests: "6" },
      { guests: "12.5" },
      { city: "Seattle, WA" },
      { diets: ["paleo"] },
      { deliverAt: "25:00" },
      { budget: "lots" },
    ]) {
      expect(cateringRequestSchema.safeParse({ ...REQUEST, ...bad }).success).toBe(false);
    }
  });

  it("reads a quote; the delivery fee may be empty", () => {
    const q = {
      requestId: "8f6c0a52-55a6-4a0b-9a39-0d5f0d6d5c11",
      food: "700",
      deliveryFee: "",
      menu: "Paneer tikka, dal, rice, naan for 40",
      validUntil: "2027-02-10",
    };
    expect(cateringQuoteSchema.parse(q)).toMatchObject({ food: 70000, deliveryFee: 0 });
    expect(cateringQuoteSchema.safeParse({ ...q, food: "" }).success).toBe(false);
    expect(cateringQuoteSchema.safeParse({ ...q, menu: "food" }).success).toBe(false);
  });

  it("needs delivery details to accept", () => {
    const a = {
      quoteId: "8f6c0a52-55a6-4a0b-9a39-0d5f0d6d5c11",
      name: "Asha",
      phone: "604 555 0123",
      address: "12 Test Ave, Surrey",
      notes: "",
    };
    expect(acceptQuoteSchema.parse(a).phone).toBe("+16045550123");
    expect(acceptQuoteSchema.safeParse({ ...a, address: "x" }).success).toBe(false);
  });

  it("says times and dates in plain words", () => {
    expect(timeLabel("18:00")).toBe("6:00 pm");
    expect(timeLabel("00:30")).toBe("12:30 am");
    expect(timeLabel("12:05")).toBe("12:05 pm");
    expect(eventDateLabel("2027-02-13")).toBe("Saturday, February 13");
  });
});
