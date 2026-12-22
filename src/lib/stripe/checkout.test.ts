import { describe, expect, it } from "vitest";
import { checkoutSessionParams, type CheckoutOrder } from "./checkout";

const order: CheckoutOrder = {
  order_id: "11111111-1111-4111-8111-111111111111",
  code: "TP-ABC123",
  kitchen_name: "Surrey Kitchen",
  kitchen_slug: "surrey-kitchen",
  stripe_account_id: "acct_123",
  plan_name: "Weekday lunch",
  meals: 5,
  subtotal_cents: 6000,
  delivery_fee_cents: 1250,
  total_cents: 7250,
  commission_cents: 900,
};
const now = new Date("2027-01-04T18:00:00Z");

describe("checkoutSessionParams", () => {
  it("is a destination charge to the kitchen with our commission as the application fee", () => {
    const p = checkoutSessionParams(order, {
      siteUrl: "https://tiffinpicks.ca",
      email: "a@example.invalid",
      now,
    });
    expect(p.payment_intent_data).toMatchObject({
      application_fee_amount: 900,
      transfer_data: { destination: "acct_123" },
      metadata: { order_id: order.order_id },
    });
    expect(p.payment_intent_data).not.toHaveProperty("on_behalf_of");
    expect(p.metadata).toEqual({ order_id: order.order_id, order_code: "TP-ABC123" });
    expect(p.success_url).toBe(`https://tiffinpicks.ca/account/orders/${order.order_id}?paid=1`);
    expect(p.expires_at).toBe(now.getTime() / 1000 + 31 * 60);
  });

  it("charges exactly the order total, delivery as its own line", () => {
    const p = checkoutSessionParams(order, { siteUrl: "https://x", email: "a@example.invalid", now });
    const sum = p.line_items!.reduce((s, l) => s + l.price_data!.unit_amount! * l.quantity!, 0);
    expect(sum).toBe(order.total_cents);
    expect(p.line_items!.map((l) => l.price_data!.product_data!.name)).toEqual([
      "Weekday lunch, 5 meals",
      "Delivery (5 meals)",
    ]);
    const free = checkoutSessionParams(
      { ...order, delivery_fee_cents: 0, total_cents: 6000 },
      { siteUrl: "https://x", email: "a@example.invalid", now },
    );
    expect(free.line_items).toHaveLength(1);
  });

  it("names a catering booking by its guests and returns to the request on cancel", () => {
    const p = checkoutSessionParams(
      {
        ...order,
        plan_name: "Catering for 40 guests",
        meals: 1,
        subtotal_cents: 70000,
        delivery_fee_cents: 5000,
        total_cents: 75000,
        commission_cents: 10500,
        catering_request_id: "req-1",
      },
      { siteUrl: "https://x", email: "a@example.invalid", now },
    );
    expect(p.line_items!.map((l) => l.price_data!.product_data!.name)).toEqual([
      "Catering for 40 guests",
      "Delivery",
    ]);
    expect(p.cancel_url).toBe("https://x/account/catering/req-1");
    expect(p.payment_intent_data?.application_fee_amount).toBe(10500);
  });
});
