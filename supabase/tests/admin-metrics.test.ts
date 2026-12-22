import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Admin metrics (milestone 6): totals, kitchen health and city coverage, admins only.

let db: pg.Client;
let adminId: string;
let ownerId: string;
let kitchenId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
afterEach(async () => {
  await db.query("rollback");
});

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
const RANGE = "current_date - 10, current_date";

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, first_approved_at)
       values ($1, 'Metrics Kitchen', 'surrey', '+16045550155', now()) returning id`,
      [ownerId],
    )
  ).id;
  const customer = await createUser(db);
  const { id: orderId } = await one(
    `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents,
       total_cents, commission_bps, commission_cents, paid_at, refunded_cents)
     values ($1, $2, (select id from test_plan), 'active', 3, 'C', '+16045550111', 'surrey', '1 Test St',
       current_date - 3, 3000, 0, 3000, 1500, 450, now() - interval '3 days', 500) returning id`,
    [customer, kitchenId],
  );
  // One on time, one late, one failed.
  await db.query(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status, delivered_at)
     values ($1, $2, current_date - 3, '11:30', '13:30', 'delivered',
               ((current_date - 3) + time '12:00') at time zone 'America/Vancouver'),
            ($1, $2, current_date - 2, '11:30', '13:30', 'delivered',
               ((current_date - 2) + time '15:00') at time zone 'America/Vancouver'),
            ($1, $2, current_date - 1, '11:30', '13:30', 'failed', null)`,
    [orderId, kitchenId],
  );
  await db.query(
    `insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id)
     values ($1, $2, 'transfer_reversal', -500, 'trr_metrics')`,
    [kitchenId, orderId],
  );
});

describe("admin metrics", () => {
  it("totals orders, money and meals over the range", async () => {
    const m = await as(adminId, () => one(`select public.admin_metrics(${RANGE}) as m`));
    expect(m.m).toMatchObject({ meals_on_time: expect.any(Number) });
    expect(m.m.orders).toBeGreaterThanOrEqual(1);
    expect(m.m.sales_cents).toBeGreaterThanOrEqual(3000);
  });

  it("reports each kitchen's on-time rate, failures, refunds it caused and complaints", async () => {
    const row = await as(adminId, () =>
      one(`select * from public.kitchen_health(${RANGE}) where vendor_id = $1`, [kitchenId]),
    );
    expect(row).toMatchObject({
      orders: 1,
      meals_delivered: 2,
      meals_on_time: 1,
      meals_failed: 1,
      refunds_cents: 500,
      complaints: 0,
      reviews: 0,
      rating: null,
    });
  });

  it("shows demand against coverage for every service city", async () => {
    const surrey = await as(adminId, () => one("select * from public.city_coverage() where city = 'surrey'"));
    expect(surrey).toMatchObject({ orders_30_days: expect.any(Number), kitchens: expect.any(Number) });
    expect(surrey.orders_30_days).toBeGreaterThanOrEqual(1);
  });

  it("refuses everyone but admins, and silly ranges", async () => {
    for (const who of [ownerId, await createUser(db)]) {
      expect(await as(who, () => errorCode(db, `select public.admin_metrics(${RANGE})`))).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      expect(await as(who, () => errorCode(db, `select * from public.kitchen_health(${RANGE})`))).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      expect(await as(who, () => errorCode(db, "select * from public.city_coverage()"))).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
    await actAs(db, "anon");
    expect(await errorCode(db, `select public.admin_metrics(${RANGE})`)).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
    expect(
      await as(adminId, () => errorCode(db, "select public.admin_metrics(current_date, current_date - 1)")),
    ).toBe("P0001");
  });
});
