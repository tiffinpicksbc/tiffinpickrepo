import { describe, expect, it } from "vitest";
import {
  creditLine,
  creditRulesSchema,
  earnCreditText,
  isReferralCode,
  launchCreditText,
  referralText,
  unusedCreditNote,
  type MyCredit,
} from "./credits";

const now = new Date("2027-01-10T20:00:00Z");
const credit = {
  id: "c1",
  kind: "launch",
  amount_cents: 1000,
  min_order_cents: 10000,
  expires_at: "2027-02-01T20:00:00Z",
  used_on: null,
};

describe("customer credits", () => {
  it("says when a credit is ready, used or expired", () => {
    expect(creditLine(credit, now)).toEqual({
      title: "$10 welcome credit",
      status: "Comes off your next order, on a plan of $100 or more. Use it by Feb 1, 2027.",
      ready: true,
    });
    expect(creditLine({ ...credit, kind: "spend", used_on: "TP-1A2B3C" }, now)).toEqual({
      title: "$10 thank-you credit",
      status: "Used on order TP-1A2B3C",
      ready: false,
    });
    expect(creditLine({ ...credit, expires_at: "2027-01-01T20:00:00Z" }, now).status).toBe(
      "Expired Jan 1, 2027",
    );
  });

  it("explains the rules in force, or nothing when switched off", () => {
    const rules = {
      launch_credit_cents: 1000,
      credit_amount_cents: 1000,
      credit_every_cents: 30000,
      credit_min_order_cents: 10000,
      credit_days: 60,
      referral_credit_cents: 500,
      referral_monthly_limit: 5,
    };
    expect(referralText(rules)).toBe(
      "Your friend gets $10 off their first plan of $100 or more. You get $5 once their first meal from a plan of $100 or more is delivered, for up to 5 friends a month.",
    );
    expect(referralText({ ...rules, referral_monthly_limit: 0 })).toBeNull();
    expect(creditLine({ ...credit, kind: "referral", amount_cents: 500 }, now).title).toBe(
      "$5 credit for inviting a friend",
    );
    expect(earnCreditText(rules)).toBe(
      "For every $300 of meals delivered to you, you get $10 off a later order. Credits last 60 days.",
    );
    expect(earnCreditText({ ...rules, credit_every_cents: 0 })).toBeNull();
    expect(launchCreditText(rules)).toBe("Sign up and get $10 off your first plan of $100 or more.");
    expect(launchCreditText({ ...rules, launch_credit_cents: 0 })).toBeNull();
  });
});

describe("creditRulesSchema", () => {
  it("takes whole dollars and days", () => {
    expect(
      creditRulesSchema.parse({
        launchCredit: "10",
        creditAmount: "10",
        creditEvery: "300",
        creditMinOrder: "100",
        creditDays: "60",
        referralCredit: "5",
        referralLimit: "5",
      }),
    ).toEqual({
      launchCredit: 1000,
      creditAmount: 1000,
      creditEvery: 30000,
      creditMinOrder: 10000,
      creditDays: 60,
      referralCredit: 500,
      referralLimit: 5,
    });
  });
  it("refuses too much and odd values", () => {
    const ok = {
      launchCredit: "0",
      creditAmount: "0",
      creditEvery: "0",
      creditMinOrder: "0",
      creditDays: "7",
      referralCredit: "0",
      referralLimit: "0",
    };
    expect(creditRulesSchema.safeParse(ok).success).toBe(true);
    expect(creditRulesSchema.safeParse({ ...ok, launchCredit: "51" }).success).toBe(false);
    expect(creditRulesSchema.safeParse({ ...ok, creditAmount: "5.5" }).success).toBe(false);
    expect(creditRulesSchema.safeParse({ ...ok, creditDays: "400" }).success).toBe(false);
    expect(creditRulesSchema.safeParse({ ...ok, referralLimit: "51" }).success).toBe(false);
  });
  it("knows an invite code", () => {
    expect(isReferralCode("ABCD2345")).toBe(true);
    expect(isReferralCode("abcd2345")).toBe(true);
    expect(isReferralCode("ABCD1O45")).toBe(false);
    expect(isReferralCode("../admin")).toBe(false);
  });
});

describe("unusedCreditNote", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const credit = (over: Partial<MyCredit>): MyCredit => ({
    id: "c1",
    kind: "launch",
    amount_cents: 1000,
    min_order_cents: 5000,
    expires_at: "2027-01-23T12:00:00Z",
    used_on: null,
    ...over,
  });

  it("says a plan under the minimum doesn't use the credit, and until when it keeps", () => {
    expect(unusedCreditNote([credit({})], 2500, now)).toBe(
      "Your $10 welcome credit works on plans of $50 or more, so it isn't used on this one. It stays in your account until Jan 23, 2027.",
    );
  });

  it("explains a credit bigger than the plan can take", () => {
    expect(unusedCreditNote([credit({ min_order_cents: 0 })], 2500, now)).toMatch(
      /is more than this plan can take, so it isn't used here\. It works on a bigger plan\./,
    );
  });

  it("ignores used and expired credits", () => {
    expect(
      unusedCreditNote(
        [credit({ used_on: "TP-1" }), credit({ id: "c2", expires_at: "2026-12-01T00:00:00Z" })],
        2500,
        now,
      ),
    ).toBeNull();
  });
});
