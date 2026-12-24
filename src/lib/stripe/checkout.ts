import type Stripe from "stripe";

// Stripe Checkout for one order, as locked with Stripe: a destination charge on the platform, the kitchen's
// connected account receiving the transfer, our commission taken as the application fee. Prices come from the
// order the database priced, never from the browser.

export type CheckoutOrder = {
  order_id: string;
  code: string;
  kitchen_name: string;
  kitchen_slug: string;
  stripe_account_id: string;
  plan_name: string | null;
  meals: number;
  subtotal_cents: number;
  delivery_fee_cents: number;
  /** The kitchen's GST, when it charges GST. */
  tax_cents?: number;
  total_cents: number;
  commission_cents: number;
  /** Set for a catering booking: the request it answers. */
  catering_request_id?: string | null;
};

/** The Tiffin Picks credit an order used: what the food and delivery cost less what the customer pays. */
export const orderCreditCents = (o: {
  subtotal_cents: number;
  delivery_fee_cents: number;
  tax_cents?: number;
  total_cents: number;
}) => Math.max(0, o.subtotal_cents + o.delivery_fee_cents + (o.tax_cents ?? 0) - o.total_cents);

const formatCredit = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Stripe's minimum: a Checkout Session must stay open at least 30 minutes. The database holds slots for 35. */
export const CHECKOUT_MINUTES = 31;

export function checkoutSessionParams(
  order: CheckoutOrder,
  opts: { siteUrl: string; email: string; now: Date },
): Stripe.Checkout.SessionCreateParams {
  const catering = !!order.catering_request_id;
  const meals = `${order.meals} ${order.meals === 1 ? "meal" : "meals"}`;
  // A Tiffin Picks credit comes off the food (the order's total already has it taken off).
  const credit = orderCreditCents(order);
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      quantity: 1,
      price_data: {
        currency: "cad",
        unit_amount: order.subtotal_cents - credit,
        product_data: {
          name:
            (catering ? (order.plan_name ?? "Catering") : `${order.plan_name ?? "Tiffin plan"}, ${meals}`) +
            (credit > 0 ? ` (${formatCredit(credit)} Tiffin Picks credit applied)` : ""),
          description: order.kitchen_name,
        },
      },
    },
  ];
  if (order.delivery_fee_cents > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "cad",
        unit_amount: order.delivery_fee_cents,
        product_data: { name: catering ? "Delivery" : `Delivery (${meals})` },
      },
    });
  }
  if (order.tax_cents) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "cad",
        unit_amount: order.tax_cents,
        product_data: { name: `GST charged by ${order.kitchen_name}` },
      },
    });
  }
  const metadata = { order_id: order.order_id, order_code: order.code };
  return {
    mode: "payment",
    customer_email: opts.email,
    client_reference_id: order.order_id,
    line_items: lineItems,
    metadata,
    payment_intent_data: {
      application_fee_amount: order.commission_cents,
      transfer_data: { destination: order.stripe_account_id },
      description: `Tiffin Picks order ${order.code} from ${order.kitchen_name}`,
      metadata,
    },
    expires_at: Math.floor(opts.now.getTime() / 1000) + CHECKOUT_MINUTES * 60,
    success_url: `${opts.siteUrl}/account/orders/${order.order_id}?paid=1`,
    cancel_url: catering
      ? `${opts.siteUrl}/account/catering/${order.catering_request_id}`
      : `${opts.siteUrl}/kitchens/${order.kitchen_slug}#plans`,
  };
}
