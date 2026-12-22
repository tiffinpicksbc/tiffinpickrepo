import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
const single = vi.fn();
vi.mock("@/server/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ single }) }) }),
  }),
}));
const sendEmail = vi.fn();
vi.mock("@/server/email", () => ({ sendEmail }));
const stripeApi = {
  paymentIntents: { retrieve: vi.fn() },
  refunds: { list: vi.fn() },
  applicationFees: { listRefunds: vi.fn() },
};
vi.mock("@/server/stripe/client", () => ({ stripe: () => stripeApi }));

const { handleChargeRefunded, handleCheckoutExpired, handleCheckoutPaid } = await import("./orders");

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
