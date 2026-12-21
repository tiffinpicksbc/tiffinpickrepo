import { describe, expect, it } from "vitest";
import { fieldErrors, formDataToObject, studentWaitlistSchema, vendorInterestSchema } from "./waitlist";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe("studentWaitlistSchema", () => {
  const valid = { email: "  Priya@Example.com ", postalCode: "v3w 1a1", diet: "veg", cuisines: ["punjabi"] };

  it("accepts a minimal valid sign-up and normalises it", () => {
    const r = studentWaitlistSchema.parse(valid);
    expect(r).toMatchObject({
      email: "priya@example.com",
      postalCode: "V3W",
      diet: "veg",
      consentEmail: false,
    });
    expect(r.firstName).toBeUndefined();
  });

  it("needs a postal code or a campus", () => {
    const r = studentWaitlistSchema.safeParse({ email: "a@b.ca", postalCode: "", campus: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).postalCode).toMatch(/postal code or choose/);
  });

  it("accepts a campus instead of a postal code", () => {
    expect(studentWaitlistSchema.parse({ email: "a@b.ca", campus: "sfu_surrey" }).campus).toBe("sfu_surrey");
  });

  it("rejects unknown campuses, diets and cuisines", () => {
    expect(studentWaitlistSchema.safeParse({ ...valid, campus: "hogwarts" }).success).toBe(false);
    expect(studentWaitlistSchema.safeParse({ ...valid, diet: "keto" }).success).toBe(false);
    expect(studentWaitlistSchema.safeParse({ ...valid, cuisines: ["pizza"] }).success).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(studentWaitlistSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
  });

  it("records consent only when the box was ticked", () => {
    expect(studentWaitlistSchema.parse({ ...valid, consentEmail: "on" }).consentEmail).toBe(true);
    expect(studentWaitlistSchema.parse(valid).consentEmail).toBe(false);
    expect(studentWaitlistSchema.safeParse({ ...valid, consentEmail: "nope" }).success).toBe(false);
  });

  it("limits the start date to the next year", () => {
    expect(studentWaitlistSchema.parse({ ...valid, startDate: inDays(30) }).startDate).toBe(inDays(30));
    expect(studentWaitlistSchema.safeParse({ ...valid, startDate: inDays(-2) }).success).toBe(false);
    expect(studentWaitlistSchema.safeParse({ ...valid, startDate: inDays(400) }).success).toBe(false);
  });

  it("normalises an optional phone number", () => {
    expect(studentWaitlistSchema.parse({ ...valid, phone: "604 555 0199" }).phone).toBe("+16045550199");
    expect(studentWaitlistSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
  });
});

describe("vendorInterestSchema", () => {
  const valid = {
    businessName: "Sample Kitchen",
    contactName: "Asha",
    email: "kitchen@example.com",
    phone: "604-555-0100",
    cuisines: ["gujarati"],
    deliveryAreas: "Surrey, v3w; V3S\nSurrey, Delta",
    permitStatus: "yes",
    permitAuthority: "fraser_health",
    alreadyDelivers: "yes",
    dailyCapacity: "40",
  };

  it("parses delivery areas into a de-duplicated list", () => {
    const r = vendorInterestSchema.parse(valid);
    expect(r.deliveryAreas).toEqual(["Surrey", "V3W", "V3S", "Delta"]);
    expect(r.dailyCapacity).toBe(40);
    expect(r.phone).toBe("+16045550100");
  });

  it("requires an authority unless the vendor has no permit", () => {
    expect(vendorInterestSchema.safeParse({ ...valid, permitAuthority: "" }).success).toBe(false);
    expect(
      vendorInterestSchema.safeParse({ ...valid, permitStatus: "no", permitAuthority: "" }).success,
    ).toBe(true);
  });

  it("requires at least one cuisine and one area", () => {
    expect(vendorInterestSchema.safeParse({ ...valid, cuisines: [] }).success).toBe(false);
    expect(vendorInterestSchema.safeParse({ ...valid, deliveryAreas: " , ; " }).success).toBe(false);
  });

  it("rejects out-of-range capacity", () => {
    expect(vendorInterestSchema.safeParse({ ...valid, dailyCapacity: "0" }).success).toBe(false);
    expect(vendorInterestSchema.safeParse({ ...valid, dailyCapacity: "2.5" }).success).toBe(false);
  });
});

describe("formDataToObject", () => {
  it("collects repeated keys into arrays and defaults missing arrays", () => {
    const fd = new FormData();
    fd.append("email", "a@b.ca");
    fd.append("cuisines", "punjabi");
    fd.append("cuisines", "jain");
    expect(formDataToObject(fd, ["cuisines", "extra"])).toEqual({
      email: "a@b.ca",
      cuisines: ["punjabi", "jain"],
      extra: [],
    });
  });
});
