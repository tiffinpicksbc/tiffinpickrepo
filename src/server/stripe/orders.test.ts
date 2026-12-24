import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
const single = vi.fn();
const maybeSingle = vi.fn();
vi.mock("@/server/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ single, maybeSingle }) }) }),
  }),
}));
const sendEmail = vi.fn();
vi.mock("@/server/email", () => ({ sendEmail }));
vi.mock("@/server/kitchens", () => ({ orderRules: async () => ({ change_cutoff_hours: 12 }) }));
const stripeApi = {
  paymentIntents: { retrieve: vi.fn() },
  refunds: { list: vi.fn() },
  applicationFees: { listRefunds: vi.fn() },
};
vi.mock("@/server/stripe/client", () => ({ stripe: () => stripeApi }));

const takeBack = vi.fn();
vi.mock("@/server/stripe/kitchen-money", () => ({ takeBack }));

const { disputeCost, handleChargeRefunded, handleCheckoutExpired, handleCheckoutPaid, handleDisputeClosed } =
  await import("./orders");

const ORDER = "11111111-1111-4111-8111-111111111111";
const session = (over: object = {}) =>
  ({
    id: "cs_1",
    metadata: { order_id: ORDER },
    payment_status: "paid",
    payment_intent: "pi_1",
    amount_total: 7250,
    customer_details: { email: "a@example.invalid" },
    ...over,
  }) as never;

beforeEach(() => {
  vi.resetAllMocks();
  stripeApi.paymentIntents.retrieve.mockResolvedValue({ id: "pi_1", latest_charge: "ch_1" });
  single.mockResolvedValue({
    data: {
      code: "TP-1",
      plan_name: "Week",
      meals: 5,
      total_cents: 7250,
      vendors: { business_name: "K" },
      deliveries: [],
    },
  });
});

describe("handleCheckoutPaid", () => {
  it("marks the order paid with the charge and amount, and emails the confirmation once", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await handleCheckoutPaid(session());
    expect(rpc).toHaveBeenCalledWith("mark_order_paid", {
      p_order: ORDER,
      p_session: "cs_1",
      p_payment_intent: "pi_1",
      p_charge: "ch_1",
      p_amount: 7250,
    });
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "a@example.invalid", idempotencyKey: `order-confirmation/${ORDER}` }),
    );

    sendEmail.mockClear();
    rpc.mockResolvedValue({ data: false, error: null }); // replayed event
    await handleCheckoutPaid(session());
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("ignores sessions that are not paid yet or not ours", async () => {
    await handleCheckoutPaid(session({ payment_status: "unpaid" }));
    await handleCheckoutPaid(session({ metadata: {} }));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("throws so Stripe retries when the database fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(handleCheckoutPaid(session())).rejects.toThrow("mark_order_paid: boom");
  });
});

describe("other order events", () => {
  it("cancels an expired checkout", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await handleCheckoutExpired(session({ payment_status: "unpaid" }));
    expect(rpc).toHaveBeenCalledWith("cancel_unpaid_order", { p_order: ORDER });
  });

  it("records each refund and each commission refund on a charge", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    stripeApi.refunds.list.mockReturnValue(
      (async function* () {
        yield { id: "re_1", amount: 1450, status: "succeeded" };
        yield { id: "re_x", amount: 100, status: "failed" };
        yield { id: "re_goodwill", amount: 500, status: "succeeded", metadata: { borne_by: "platform" } };
      })(),
    );
    stripeApi.applicationFees.listRefunds.mockReturnValue(
      (async function* () {
        yield { id: "fr_1", amount: 180 };
      })(),
    );
    await handleChargeRefunded({
      id: "ch_1",
      payment_intent: "pi_1",
      amount_refunded: 1450,
      application_fee: "fee_1",
    } as never);
    expect(rpc.mock.calls.map((c) => [c[1].p_refund, c[1].p_fee_refund])).toEqual([
      ["re_1", null],
      [null, null], // goodwill: the refunded total moves, nothing is taken from the kitchen
      [null, "fr_1"],
    ]);
  });
});

describe("chargebacks", () => {
  const dispute = (over: object = {}) =>
    ({
      id: "dp_1",
      status: "lost",
      payment_intent: "pi_1",
      amount: 7250,
      balance_transactions: [{ net: -7250 - 1500 }],
      ...over,
    }) as never;

  it("costs the amount withdrawn plus the fee, less anything reinstated", () => {
    expect(disputeCost({ balance_transactions: [{ net: -8750 }] } as never)).toBe(8750);
    expect(disputeCost({ balance_transactions: [{ net: -8750 }, { net: 7250 }] } as never)).toBe(1500);
  });

  it("takes a lost chargeback and its fee back from the kitchen, once per dispute", async () => {
    maybeSingle.mockResolvedValue({ data: { id: ORDER, code: "TP-1", vendor_id: "v1" } });
    takeBack.mockResolvedValue(8750);
    await handleDisputeClosed(dispute());
    expect(takeBack).toHaveBeenCalledWith({
      vendorId: "v1",
      orderId: ORDER,
      amount: 8750,
      note: "Chargeback lost on order TP-1 (amount and bank fee)",
      key: "dispute-dp_1",
      actorId: null,
    });
  });

  it("does nothing for a won dispute", async () => {
    await handleDisputeClosed(dispute({ status: "won" }));
    expect(takeBack).not.toHaveBeenCalled();
  });
});
