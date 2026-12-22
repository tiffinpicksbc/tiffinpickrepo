import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const logError = vi.fn();
vi.mock("@/lib/log", () => ({ logError: (...a: unknown[]) => logError(...a) }));
const stripeApi = { balance: { retrieve: vi.fn() }, charges: { list: vi.fn() } };
vi.mock("@/server/stripe/client", () => ({ stripe: () => stripeApi }));

const { reconcileStripe } = await import("./reconcile");

const upsert = vi.fn();
const rpc = vi.fn();
const db = { rpc, from: () => ({ upsert }) } as never;

async function* list<T>(items: T[]) {
  yield* items;
}
const charge = (id: string, extra: object = {}) => ({
  id,
  status: "succeeded",
  paid: true,
  amount: 3000,
  amount_refunded: 0,
  payment_intent: `pi_${id}`,
  transfer_data: { destination: "acct_1" },
  metadata: {},
  ...extra,
});

beforeEach(() => {
  vi.resetAllMocks();
  upsert.mockResolvedValue({ error: null });
  rpc.mockImplementation(async (fn: string) =>
    fn === "kitchen_ledger_balances"
      ? { data: [{ vendor_id: "v1", stripe_account_id: "acct_1", balance_cents: 2550 }], error: null }
      : {
          data: [
            { charge_id: "ch_1", order_id: "o1", vendor_id: "v1", recorded: true, refunded_cents: 0 },
            { charge_id: "ch_2", order_id: "o2", vendor_id: "v1", recorded: false, refunded_cents: 0 },
          ],
          error: null,
        },
  );
  stripeApi.balance.retrieve.mockResolvedValue({
    available: [{ amount: 2000, currency: "cad" }],
    pending: [{ amount: 550, currency: "cad" }],
  });
});

describe("reconcileStripe", () => {
  it("reads each kitchen's balance on its own account and checks recent charges, writing nothing to Stripe", async () => {
    stripeApi.charges.list.mockReturnValue(list([charge("ch_1"), charge("ch_failed", { status: "failed" })]));
    const result = await reconcileStripe(db, new Date("2027-01-20T20:00:00Z"));
    expect(result).toEqual({ kitchens_checked: 1, charges_checked: 1, findings: 0 });
    expect(stripeApi.balance.retrieve).toHaveBeenCalledWith({}, { stripeAccount: "acct_1" });
    const created = stripeApi.charges.list.mock.calls[0][0].created;
    expect(created.lte).toBe(Date.parse("2027-01-20T19:00:00Z") / 1000);
    expect(created.lte - created.gte).toBe(3 * 24 * 3600);
    expect(upsert).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  it("stores each difference once for the day and logs an error for alerts", async () => {
    stripeApi.balance.retrieve.mockResolvedValue({
      available: [{ amount: 100, currency: "cad" }],
      pending: [],
    });
    stripeApi.charges.list.mockReturnValue(list([charge("ch_1"), charge("ch_2")]));
    const result = await reconcileStripe(db, new Date("2027-01-20T20:00:00Z"));
    expect(result.findings).toBe(2);
    expect(upsert).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          run_on: "2027-01-20",
          kind: "kitchen_balance",
          subject: "v1",
          expected_cents: 2550,
          actual_cents: 100,
        }),
        expect.objectContaining({
          kind: "charge_not_recorded",
          subject: "ch_2",
          order_id: "o2",
          actual_cents: 3000,
        }),
      ],
      { onConflict: "run_on,kind,subject", ignoreDuplicates: true },
    );
    expect(logError).toHaveBeenCalledWith("stripe.reconciliation_mismatch", {
      findings: 2,
      kinds: "kitchen_balance,charge_not_recorded",
    });
  });
});
