import { describe, expect, it } from "vitest";
import { accountIdFromEvent, canReceivePayouts, newKitchenAccount } from "./account";
import { isTestModeKey, toStripeForm } from "./form";
import { signPayload, verifyStripeSignature } from "./signature";

describe("Stripe form encoding", () => {
  it("brackets nested keys and skips empty values", () => {
    expect(
      decodeURIComponent(
        toStripeForm({
          country: "CA",
          capabilities: { transfers: { requested: true } },
          metadata: { vendor_id: "abc", none: undefined },
          expand: ["external_accounts"],
          skip: null,
        }),
      ),
    ).toBe(
      "country=CA&capabilities[transfers][requested]=true&metadata[vendor_id]=abc&expand[0]=external_accounts",
    );
  });

  it("allows test-mode keys only", () => {
    expect(isTestModeKey("sk_test_abc")).toBe(true);
    expect(isTestModeKey("rk_test_abc")).toBe(true);
    expect(isTestModeKey("sk_live_abc")).toBe(false);
    expect(isTestModeKey("")).toBe(false);
  });
});

describe("webhook signatures", () => {
  const secret = "whsec_test_secret";
  const body = '{"id":"evt_1","type":"account.updated"}';
  const now = 1_800_000_000;

  it("accept a fresh, correct signature", async () => {
    const sig = await signPayload(body, secret, now);
    expect(await verifyStripeSignature(body, `t=${now},v1=${sig},v0=ignored`, secret, now + 10)).toBe(true);
  });

  it("reject a changed body, a wrong secret, an old timestamp or a missing header", async () => {
    const sig = await signPayload(body, secret, now);
    const header = `t=${now},v1=${sig}`;
    expect(await verifyStripeSignature(body.replace("1", "2"), header, secret, now)).toBe(false);
    expect(await verifyStripeSignature(body, header, "whsec_other", now)).toBe(false);
    expect(await verifyStripeSignature(body, header, secret, now + 301)).toBe(false);
    expect(await verifyStripeSignature(body, null, secret, now)).toBe(false);
    expect(await verifyStripeSignature(body, "t=abc,v1=", secret, now)).toBe(false);
  });
});

describe("kitchen accounts", () => {
  it("are recipients in Canada that ask for transfers", () => {
    const body = newKitchenAccount({ id: "v1", business_name: "Asha's Kitchen" }, "a@example.invalid");
    expect(body.identity.country).toBe("ca");
    expect(body.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested).toBe(true);
    expect(body.metadata.vendor_id).toBe("v1");
  });

  it("can be paid only once transfers are active", () => {
    const with_ = (status: string) => ({
      id: "acct_1",
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status } } } } },
    });
    expect(canReceivePayouts(with_("active"))).toBe(true);
    expect(canReceivePayouts(with_("pending"))).toBe(false);
    expect(canReceivePayouts({ id: "acct_1" })).toBe(false);
  });

  it("find the account an event is about", () => {
    expect(
      accountIdFromEvent({
        type: "v2.core.account[configuration.recipient].capability_status_updated",
        related_object: { id: "acct_2", type: "v2.core.account" },
      }),
    ).toBe("acct_2");
    expect(
      accountIdFromEvent({ type: "account.updated", data: { object: { id: "acct_3", object: "account" } } }),
    ).toBe("acct_3");
    expect(
      accountIdFromEvent({ type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } }),
    ).toBeNull();
  });
});
