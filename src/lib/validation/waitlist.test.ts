import { describe, expect, it } from "vitest";
import {
  customerWaitlistSchema,
  deliveryCities,
  fieldErrors,
  formDataToObject,
  kitchenInterestSchema,
} from "./waitlist";

describe("customerWaitlistSchema", () => {
  const valid = { email: "  Priya@Example.com ", city: "surrey" };

  it("needs only an email and a city", () => {
    expect(customerWaitlistSchema.parse(valid)).toEqual({
      email: "priya@example.com",
      city: "surrey",
      town: undefined,
      campus: undefined,
      diets: [],
      consentEmail: false,
    });
  });

  it("takes a friend's invite code, tidied, and refuses a wrong one", () => {
    expect(customerWaitlistSchema.parse({ ...valid, inviteCode: " k7m2-qx9p " }).inviteCode).toBe("K7M2QX9P");
    expect(customerWaitlistSchema.parse({ ...valid, inviteCode: "" }).inviteCode).toBeUndefined();
    expect(customerWaitlistSchema.safeParse({ ...valid, inviteCode: "K7M2QX9O" }).success).toBe(false);
  });

  it("asks for a city", () => {
    const r = customerWaitlistSchema.safeParse({ email: "a@b.ca", city: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).city).toBe("Please choose your city.");
  });

  it("accepts an optional campus and any number of diets, without repeats", () => {
    const r = customerWaitlistSchema.parse({
      ...valid,
      campus: "sfu_surrey",
      diets: ["veg", "non_veg", "veg"],
    });
    expect(r).toMatchObject({ campus: "sfu_surrey", diets: ["veg", "non_veg"] });
    expect(customerWaitlistSchema.parse({ ...valid, campus: "" }).campus).toBeUndefined();
  });

  it("rejects unknown cities, campuses and diets, and invalid emails", () => {
    expect(customerWaitlistSchema.safeParse({ ...valid, city: "Seattle, WA" }).success).toBe(false);
    expect(customerWaitlistSchema.safeParse({ ...valid, campus: "hogwarts" }).success).toBe(false);
    expect(customerWaitlistSchema.safeParse({ ...valid, diets: ["keto"] }).success).toBe(false);
    expect(customerWaitlistSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
  });

  it("records consent only when the box was ticked", () => {
    expect(customerWaitlistSchema.parse({ ...valid, consentEmail: "on" }).consentEmail).toBe(true);
    expect(customerWaitlistSchema.safeParse({ ...valid, consentEmail: "nope" }).success).toBe(false);
  });
});

describe("kitchenInterestSchema", () => {
  const valid = {
    contactName: "Asha",
    email: "kitchen@example.com",
    phone: "604-555-0100",
    city: "surrey",
    permitStatus: "in_progress",
  };

  it("needs name, email, phone, city and permit status; the rest is optional", () => {
    const r = kitchenInterestSchema.parse(valid);
    expect(r).toMatchObject({ phone: "+16045550100", deliveryAreas: [] });
    expect(r.businessName).toBeUndefined();
  });

  it("names each missing field", () => {
    const r = kitchenInterestSchema.safeParse({});
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(Object.keys(fieldErrors(r.error)).sort()).toEqual([
        "city",
        "contactName",
        "email",
        "permitStatus",
        "phone",
      ]);
    }
  });

  it("accepts only service-area cities as delivery areas", () => {
    expect(kitchenInterestSchema.safeParse({ ...valid, deliveryAreas: ["delta"] }).success).toBe(true);
    expect(kitchenInterestSchema.safeParse({ ...valid, deliveryAreas: ["V3W"] }).success).toBe(false);
  });

  it("puts the kitchen's own city first without repeats", () => {
    expect(deliveryCities({ city: "surrey", deliveryAreas: ["delta", "surrey", "white_rock"] })).toEqual([
      "surrey",
      "delta",
      "white_rock",
    ]);
  });
});

describe("formDataToObject", () => {
  it("collects repeated keys into arrays and defaults missing arrays", () => {
    const fd = new FormData();
    fd.append("email", "a@b.ca");
    fd.append("deliveryAreas", "surrey");
    fd.append("deliveryAreas", "delta");
    expect(formDataToObject(fd, ["deliveryAreas", "extra"])).toEqual({
      email: "a@b.ca",
      deliveryAreas: ["surrey", "delta"],
      extra: [],
    });
  });
});
