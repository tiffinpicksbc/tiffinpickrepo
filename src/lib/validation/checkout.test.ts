import { describe, expect, it } from "vitest";
import { orderFormSchema } from "./checkout";

const base = {
  planId: "11111111-1111-4111-8111-111111111111",
  name: "Asha",
  phone: "604 555 0177",
  city: "surrey",
  address: "12 Test Ave",
  notes: "",
  startsOn: "2027-01-04",
  gift: "",
  giftFrom: "",
  giftEmail: "",
  giftMessage: "",
};

describe("orderFormSchema", () => {
  it("normalises the delivery details", () => {
    const r = orderFormSchema.parse(base);
    expect(r).toMatchObject({ phone: "+16045550177", gift: false, notes: undefined, giftEmail: undefined });
  });

  it("asks who a gift is from, and checks the recipient's email", () => {
    const missing = orderFormSchema.safeParse({ ...base, gift: "on" });
    expect(missing.error?.issues.map((i) => i.path[0])).toEqual(["giftFrom"]);
    const bad = orderFormSchema.safeParse({ ...base, gift: "on", giftFrom: "Ravi", giftEmail: "nope" });
    expect(bad.error?.issues.map((i) => i.path[0])).toEqual(["giftEmail"]);
    const ok = orderFormSchema.parse({
      ...base,
      gift: "on",
      giftFrom: "Ravi",
      giftEmail: "Mom@Example.com ",
    });
    expect(ok).toMatchObject({ gift: true, giftFrom: "Ravi", giftEmail: "mom@example.com" });
  });
});
