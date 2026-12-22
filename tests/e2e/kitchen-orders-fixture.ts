import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { service, signInWithLink, sql } from "./support";

// Test data for the kitchen orders tests: an approved kitchen owned by a freshly signed-in user, with paid
// orders built like the SAMPLE seed orders (TP-SAMPLE2 waits for the kitchen; TP-SAMPLE1 is active).

const today = "(now() at time zone 'America/Vancouver')::date";

/** Signs a new owner in and gives them an approved kitchen (capacity in meals a day). */
export async function signInWithKitchen(page: Page, capacity = 10) {
  const owner = await signInWithLink(page, { next: "/kitchen" });
  await sql("update public.profiles set role = 'vendor' where id = $1", [owner.id]);
  const name = `E2E Orders Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const [{ id }] = await sql(
    `insert into public.vendors (owner_id, business_name, slug, base_city, phone, status, permit_checked_at,
       permit_expires_on, first_approved_at, daily_capacity)
     values ($1, $2, $3, 'surrey', '+16045550177', 'approved', now(), current_date + 365, now(), $4) returning id`,
    [owner.id, name, `e2e-orders-${randomUUID().slice(0, 8)}`, capacity],
  );
  await sql(
    `insert into public.vendor_delivery_days (vendor_id, weekday, window_start, window_end)
     select $1, d, '11:30', '13:30' from generate_series(1, 7) d`,
    [id],
  );
  return { ownerId: owner.id, kitchenId: id as string, name };
}

/**
 * A paid order with one meal on each of `days` (0 = today, Vancouver time). Returns its id and code.
 * `paymentIntent` makes it look paid through Stripe (the test Worker has no Stripe keys).
 */
export async function paidOrder(
  kitchenId: string,
  opts: {
    status: "awaiting_kitchen" | "active";
    customer: string;
    city?: string;
    address?: string;
    days?: number[];
    paymentIntent?: string;
  },
) {
  // A real Auth user, so emails to the customer can look the address up.
  const { data: created, error } = await service().auth.admin.createUser({
    email: `e2e-customer-${randomUUID()}@example.invalid`,
    email_confirm: true,
  });
  if (error) throw error;
  const customerId = created.user.id;
  const days = opts.days ?? [1];
  // The order points at a hidden plan, so the kitchen's public page never shows it.
  const [order] = await sql(
    `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents, active, deleted_at)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000, false, now()) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, plan_name, plan_kind,
       what_is_in_a_meal, meals, customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes,
       starts_on, subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at,
       stripe_payment_intent_id)
     values ($1, $2, (select id from test_plan), $3, 'Weekday lunch', 'weekly', 'Dal, sabzi, 4 rotis, rice', $4, $5,
       '+16045550199', $6, $7, 'Ring the side door', ${today} + $8::int, 6500, $9, 6500 + $9, 1500, 975, now(), $10)
     returning id, code`,
    [
      customerId,
      kitchenId,
      opts.status,
      days.length,
      opts.customer,
      opts.city ?? "surrey",
      opts.address ?? "456 Fraser Hwy, Surrey",
      Math.min(...days),
      300 * days.length,
      opts.paymentIntent ?? null,
    ],
  );
  await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
     select $1, $2, ${today} + d, '11:30', '13:30' from unnest($3::int[]) d`,
    [order.id, kitchenId, days],
  );
  return order as { id: string; code: string };
}
