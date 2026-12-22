import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const adminRpc = vi.fn();
vi.mock("@/server/admin/auth", () => ({
  adminOrNull: async () => ({ supabase: { rpc: adminRpc }, user: { id: "admin1" } }),
}));
const serviceRpc = vi.fn();
vi.mock("@/server/supabase/service", () => ({ createServiceClient: () => ({ rpc: serviceRpc }) }));
let ready = true;
const stripeApi = { balance: { retrieve: vi.fn() }, payouts: { create: vi.fn() } };
vi.mock("@/server/stripe/client", () => ({ stripe: () => stripeApi, stripeReady: () => ready }));

const { approvePayout } = await import("./payouts");

const ID = "22222222-2222-4222-8222-222222222222";
const form = () => {
  const f = new FormData();
  f.set("payoutId", ID);
  return f;
};
const approve = () => approvePayout({ status: "idle" }, form());

beforeEach(() => {
  vi.resetAllMocks();
  ready = true;
  adminRpc.mockResolvedValue({ data: [{ stripe_account_id: "acct_1", amount_cents: 5000 }], error: null });
  serviceRpc.mockResolvedValue({ error: null });
  stripeApi.balance.retrieve.mockResolvedValue({ available: [{ currency: "cad", amount: 9000 }] });
  stripeApi.payouts.create.mockImplementation(async (p: { amount: number }) => ({
    id: "po_1",
    amount: p.amount,
  }));
});

describe("approvePayout", () => {
  it("pays on the kitchen's account once per payout, then records it", async () => {
    expect(await approve()).toEqual({ status: "success", message: "Paid $50." });
    expect(stripeApi.payouts.create).toHaveBeenCalledWith(
      { amount: 5000, currency: "cad", metadata: { payout_id: ID } },
      { stripeAccount: "acct_1", idempotencyKey: `payout-${ID}` },
    );
    expect(serviceRpc).toHaveBeenCalledWith("record_payout", {
      p_payout: ID,
      p_stripe_payout: "po_1",
      p_amount: 5000,
      p_actor: "admin1",
    });
  });

  it("pays no more than Stripe has available, and says so", async () => {
    stripeApi.balance.retrieve.mockResolvedValue({ available: [{ currency: "cad", amount: 1200 }] });
    expect((await approve()).message).toMatch(/^Paid \$12, all that Stripe had available/);
  });

  it("pays nothing when nothing has cleared", async () => {
    stripeApi.balance.retrieve.mockResolvedValue({ available: [{ currency: "cad", amount: 0 }] });
    expect((await approve()).status).toBe("error");
    expect(stripeApi.payouts.create).not.toHaveBeenCalled();
  });

  it("passes on the database's refusal and needs Stripe", async () => {
    adminRpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "This payout is already decided." },
    });
    expect(await approve()).toEqual({ status: "error", message: "This payout is already decided." });
    ready = false;
    expect((await approve()).message).toMatch(/Stripe is not set up/);
  });

  it("reports a Stripe failure without recording a payout", async () => {
    stripeApi.payouts.create.mockRejectedValue(new Error("insufficient funds"));
    expect((await approve()).status).toBe("error");
    expect(serviceRpc).not.toHaveBeenCalled();
  });
});
