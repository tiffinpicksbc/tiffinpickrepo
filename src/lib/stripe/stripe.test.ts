import { describe, expect, it } from "vitest";
import {
  canReceivePayouts,
  detailsDue,
  isAccountStatusEvent,
  isTestModeKey,
  isTestPublishableKey,
  newKitchenAccount,
} from "./account";

describe("Stripe keys", () => {
  it("allow sandbox keys only", () => {
    expect(isTestModeKey("sk_test_abc")).toBe(true);
    expect(isTestModeKey("rk_test_abc")).toBe(true);
    expect(isTestModeKey("sk_live_abc")).toBe(false);
    expect(isTestModeKey("")).toBe(false);
    expect(isTestPublishableKey("pk_test_abc")).toBe(true);
    expect(isTestPublishableKey("pk_live_abc")).toBe(false);
  });
});

describe("kitchen accounts", () => {
  it("are created exactly as locked with Stripe", () => {
    const body = newKitchenAccount({ id: "v1", business_name: "Asha's Kitchen" }, "a@example.invalid");
    expect(body).toMatchObject({
      dashboard: "express",
      identity: { country: "ca", entity_type: "individual" },
      configuration: {
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      defaults: {
        currency: "cad",
        responsibilities: { fees_collector: "application", losses_collector: "application" },
      },
      contact_email: "a@example.invalid",
      display_name: "Asha's Kitchen",
      metadata: { vendor_id: "v1" },
    });
    expect(Object.keys(body.configuration)).toEqual(["recipient"]);
  });

  it("are set up as a company when the owner says so", () => {
    const body = newKitchenAccount({ id: "v1", business_name: "Asha's Kitchen" }, undefined, "company");
    expect(body.identity).toEqual({ country: "ca", entity_type: "company" });
  });

  it("can be paid only once transfers are active", () => {
    const withStatus = (status: string) => ({
      id: "acct_1",
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status } } } } },
    });
    expect(canReceivePayouts(withStatus("active"))).toBe(true);
    expect(canReceivePayouts(withStatus("restricted"))).toBe(false);
    expect(canReceivePayouts({ id: "acct_1" })).toBe(false);
  });

  it("need details when Stripe is waiting on the kitchen for something due now", () => {
    const entry = (awaiting: string, status: string) => ({
      id: "acct_1",
      requirements: { entries: [{ awaiting_action_from: awaiting, minimum_deadline: { status } }] },
    });
    expect(detailsDue(entry("user", "currently_due"))).toBe(true);
    expect(detailsDue(entry("user", "past_due"))).toBe(true);
    expect(detailsDue(entry("user", "eventually_due"))).toBe(false);
    expect(detailsDue(entry("stripe", "currently_due"))).toBe(false);
    expect(detailsDue({ id: "acct_1", requirements: { entries: [] } })).toBe(false);
  });
});

describe("thin account events", () => {
  it("that can change a kitchen's status are recognised", () => {
    for (const type of [
      "v2.core.account.updated",
      "v2.core.account[requirements].updated",
      "v2.core.account[configuration.recipient].capability_status_updated",
      "v2.core.account[configuration.recipient].updated",
    ]) {
      expect(isAccountStatusEvent(type)).toBe(true);
    }
    expect(isAccountStatusEvent("v2.core.account_link.returned")).toBe(false);
    expect(isAccountStatusEvent("payment_intent.succeeded")).toBe(false);
  });
});
