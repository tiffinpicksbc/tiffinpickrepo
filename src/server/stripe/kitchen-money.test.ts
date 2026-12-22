import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
let chargeRows: { stripe_object_id: string; order_id: string }[] = [];
const query = {
  select: () => query,
  eq: () => query,
  not: () => query,
  order: () => query,
  limit: () => query,
  single: () => Promise.resolve({ data: { stripe_account_id: "acct_1" } }),
  then: (resolve: (v: unknown) => void) => resolve({ data: chargeRows, error: null }),
};
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({ rpc, from: () => query }) }));
const stripeApi = {
  charges: { retrieve: vi.fn() },
  transfers: { createReversal: vi.fn(), create: vi.fn() },
};
vi.mock("@/server/stripe/client", () => ({ stripe: () => stripeApi }));

const { credit, takeBack } = await import("./kitchen-money");

const MOVE = { vendorId: "v1", amount: 1500, note: "Dispute fee on TP-1", key: "k1", actorId: "admin1" };

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ error: null });
  chargeRows = [
    { stripe_object_id: "ch_new", order_id: "o2" },
    { stripe_object_id: "ch_old", order_id: "o1" },
  ];
  stripeApi.charges.retrieve.mockImplementation(async (id: string) => ({
    transfer:
      id === "ch_new"
        ? { id: "tr_new", amount: 1000, amount_reversed: 400 }
        : { id: "tr_old", amount: 5000, amount_reversed: 0 },
  }));
  stripeApi.transfers.createReversal.mockImplementation(async (tr: string) => ({ id: `trr_${tr}` }));
});

describe("takeBack", () => {
  it("reverses the most recent transfers until the amount is covered, and records each reversal", async () => {
    expect(await takeBack(MOVE)).toBe(1500);
    expect(
      stripeApi.transfers.createReversal.mock.calls.map((c) => [c[0], c[1].amount, c[2].idempotencyKey]),
    ).toEqual([
      ["tr_new", 600, "k1-tr_new"],
      ["tr_old", 900, "k1-tr_old"],
    ]);
    expect(
      rpc.mock.calls.map((c) => [c[1].p_kind, c[1].p_amount_cents, c[1].p_stripe_object, c[1].p_order]),
    ).toEqual([
      ["transfer_reversal", -600, "trr_tr_new", "o2"],
      ["transfer_reversal", -900, "trr_tr_old", "o1"],
    ]);
  });

  it("says how much it could take when the transfers don't cover it", async () => {
    chargeRows = [chargeRows[0]];
    expect(await takeBack(MOVE)).toBe(600);
  });

  it("stops if recording fails, so an admin sees the error", async () => {
    rpc.mockResolvedValue({ error: { code: "42501" } });
    await expect(takeBack(MOVE)).rejects.toThrow("record_kitchen_money failed");
  });
});

describe("credit", () => {
  it("transfers to the kitchen's Stripe account and records it", async () => {
    stripeApi.transfers.create.mockResolvedValue({ id: "tr_credit" });
    await credit(MOVE);
    expect(stripeApi.transfers.create).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1500, currency: "cad", destination: "acct_1" }),
      { idempotencyKey: "k1" },
    );
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_kind: "adjustment",
      p_amount_cents: 1500,
      p_stripe_object: "tr_credit",
    });
  });
});
