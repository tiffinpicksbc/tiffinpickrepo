import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Checkout (milestone 4): prices and meal days are decided by the database, slots are held while the customer
// pays, and Stripe's webhook records payments, refunds and chargebacks once each.

let db: pg.Client;
let customerId: string;
let ownerId: string;
let kitchenId: string;
let planId: string;

const FAILED = "P0001";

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
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}

/** A start date safely past the 12-hour change cutoff whatever the time of day. */
const START = "(now() at time zone 'America/Vancouver')::date + 3";

const PLACE = `select public.place_order($1, 'Asha Test', '+16045550123', $2, '12 Test Ave', 'Ring twice', ${START}) as id`;
const place = (userId: string, city = "surrey", plan = planId) =>
  as(userId, async () => (await one(PLACE, [plan, city])).id as string);
const placeError = (userId: string, city = "surrey", plan = planId) =>
  as(userId, () => errorCode(db, PLACE, [plan, city]));
const days = (orderId: string) =>
  rows("select deliver_on::text from public.deliveries where order_id = $1 order by deliver_on", [
    orderId,
  ]).then((r) => r.map((x) => x.deliver_on as string));

beforeEach(async () => {
  await db.query("begin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, delivery_fee_cents, stripe_account_id)
       values ($1, 'Checkout Kitchen', 'surrey', '+16045550166', 'approved', now(), current_date + 90, true, 250,
         'acct_test_checkout')
       returning id`,
      [ownerId],
    )
  ).id;
  await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
  await db.query(
    "update public.service_cities set orders_open = true, opened_at = now() where city = 'surrey'",
  );
  await db.query(
    "insert into public.vendor_delivery_days select $1, d, '11:30', '13:30' from generate_series(1, 7) d",
    [kitchenId],
  );
  await db.query("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [
    kitchenId,
  ]);
  planId = (
    await one(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Week', 'Dal, rotis', 5, 6000) returning id`,
      [kitchenId],
    )
  ).id;
});

describe("place_order", () => {
  it("prices the order in the database and schedules one meal per delivery day", async () => {
    const id = await place(customerId);
    const order = await one("select * from public.orders where id = $1", [id]);
    expect(order).toMatchObject({
      status: "pending_payment",
      customer_id: customerId,
      plan_name: "Week",
      meals: 5,
      subtotal_cents: 6000,
      delivery_fee_cents: 1250, // the kitchen's fee for each of the 5 deliveries
      tax_cents: 0,
      total_cents: 7250,
      commission_bps: 1500, // platform default
      commission_cents: 900, // on the food only
      delivery_notes: "Ring twice",
    });
    const d = await days(id);
    expect(d).toHaveLength(5);
    expect(new Set(d).size).toBe(5);
    const { start } = await one(`select (${START})::text as start`);
    expect(d[0]).toBe(start);
    expect((await one("select starts_on::text from public.orders where id = $1", [id])).starts_on).toBe(
      start,
    );
  });

  it("uses the kitchen's own commission rate", async () => {
    await db.query("update public.vendors set commission_bps = 1000 where id = $1", [kitchenId]);
    const id = await place(customerId);
    expect(
      await one("select commission_bps, commission_cents from public.orders where id = $1", [id]),
    ).toEqual({
      commission_bps: 1000,
      commission_cents: 600,
    });
  });

  it("skips closed dates and full days", async () => {
    await db.query(`insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, ${START})`, [
      kitchenId,
    ]);
    const first = await days(await place(customerId));
    const { start } = await one(`select (${START})::text as start`);
    expect(first).not.toContain(start);

    await db.query("update public.vendors set daily_capacity = 1 where id = $1", [kitchenId]);
    const second = await days(await place(await createUser(db)));
    expect(second.filter((d) => first.includes(d))).toEqual([]);
  });

  it("keeps new kitchens under their daily order limit", async () => {
    await db.query(
      "update public.vendors set first_approved_at = now(), new_kitchen_daily_order_limit = 1 where id = $1",
      [kitchenId],
    );
    const first = await days(await place(customerId));
    const second = await days(await place(await createUser(db)));
    expect(second.filter((d) => first.includes(d))).toEqual([]);
    // Once the new-kitchen period is over, the limit no longer applies.
    await db.query(
      "update public.vendors set first_approved_at = now() - interval '400 days' where id = $1",
      [kitchenId],
    );
    expect(await days(await place(await createUser(db)))).toEqual(first);
  });

  it("frees the slots of a checkout that expired or was abandoned", async () => {
    await db.query("update public.vendors set daily_capacity = 1 where id = $1", [kitchenId]);
    const first = await place(customerId);
    await db.query("select public.cancel_unpaid_order($1)", [first]);
    expect(await days(await place(await createUser(db)))).toEqual(await days(first));

    const stale = await place(await createUser(db));
    await db.query("update public.orders set created_at = now() - interval '2 hours' where id = $1", [stale]);
    expect(await days(await place(await createUser(db)))).toEqual(await days(stale));
  });

  it("refuses cities the kitchen does not serve, unlisted kitchens, own kitchens and too many open checkouts", async () => {
    expect(await placeError(customerId, "delta")).toBe(FAILED);
    expect(await placeError(ownerId)).toBe(FAILED);
    for (let i = 0; i < 3; i++) await place(customerId);
    expect(await placeError(customerId)).toBe(FAILED);
    await db.query("update public.vendors set payouts_enabled = false where id = $1", [kitchenId]);
    expect(await placeError(await createUser(db))).toBe(FAILED);
  });

  it("waits for ordering to open in the delivery city", async () => {
    await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'delta')", [kitchenId]);
    expect(await placeError(customerId, "delta")).toBe(FAILED);
    await db.query(
      "update public.service_cities set orders_open = true, opened_at = now() where city = 'delta'",
    );
    expect(await place(customerId, "delta")).toBeTruthy();
  });

  it("records a gift with who it is from", async () => {
    const id = await as(
      customerId,
      async () =>
        (
          await one(
            `select public.place_order($1, 'Mom', '+16045550123', 'surrey', '12 Test Ave', null, ${START},
             'Ravi', 'Mom@Example.com', 'Eat well!') as id`,
            [planId],
          )
        ).id,
    );
    expect(
      await one("select is_gift, gift_from, gift_email, gift_message from public.orders where id = $1", [id]),
    ).toEqual({ is_gift: true, gift_from: "Ravi", gift_email: "mom@example.com", gift_message: "Eat well!" });
    expect(
      (await one("select is_gift from public.orders where id = $1", [await place(await createUser(db))]))
        .is_gift,
    ).toBe(false);
  });

  it("is only for signed-in customers", async () => {
    await actAs(db, "anon");
    expect(await errorCode(db, PLACE, [planId, "surrey"])).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("previews prices and days for anyone, without placing anything", async () => {
    await actAs(db, "anon");
    const { p } = await one(`select public.checkout_preview($1, ${START}) as p`, [planId]);
    await db.query("reset role");
    expect(p).toMatchObject({
      subtotal_cents: 6000,
      delivery_fee_cents: 1250,
      total_cents: 7250,
      can_schedule: true,
    });
    expect(p.days).toHaveLength(5);
    expect(
      (await one("select count(*)::int as n from public.orders where vendor_id = $1", [kitchenId])).n,
    ).toBe(0);
  });

  it("gives checkout details only to the customer who placed the unpaid order", async () => {
    const id = await place(customerId);
    expect(await as(customerId, () => rows("select * from public.checkout_details($1)", [id]))).toEqual([
      expect.objectContaining({
        stripe_account_id: "acct_test_checkout",
        total_cents: 7250,
        commission_cents: 900,
      }),
    ]);
    expect(
      await as(await createUser(db), () => rows("select * from public.checkout_details($1)", [id])),
    ).toEqual([]);
  });
});

describe("webhook functions", () => {
  it("records a payment once, with the charge and the commission in the ledger", async () => {
    const id = await place(customerId);
    const pay = () => one("select public.mark_order_paid($1, 'cs_1', 'pi_1', 'ch_1', 7250) as r", [id]);
    expect((await pay()).r).toBe(true);
    expect((await pay()).r).toBe(false);
    expect(
      await one("select status, stripe_payment_intent_id from public.orders where id = $1", [id]),
    ).toEqual({
      status: "awaiting_kitchen",
      stripe_payment_intent_id: "pi_1",
    });
    expect(
      await rows("select kind, amount_cents from public.ledger_entries where order_id = $1 order by kind", [
        id,
      ]),
    ).toEqual([
      { kind: "charge", amount_cents: 7250 },
      { kind: "application_fee", amount_cents: -900 },
    ]);
  });

  it("refuses a payment that does not match the order total", async () => {
    const id = await place(customerId);
    expect(await errorCode(db, "select public.mark_order_paid($1, 'cs_1', 'pi_1', 'ch_1', 100)", [id])).toBe(
      FAILED,
    );
  });

  it("takes a payment that arrives after the checkout expired, and brings its meals back", async () => {
    const id = await place(customerId);
    await db.query("select public.cancel_unpaid_order($1)", [id]);
    await db.query("select public.mark_order_paid($1, 'cs_1', 'pi_1', 'ch_1', 7250)", [id]);
    expect((await one("select status from public.orders where id = $1", [id])).status).toBe(
      "awaiting_kitchen",
    );
    expect(await rows("select distinct status from public.deliveries where order_id = $1", [id])).toEqual([
      { status: "scheduled" },
    ]);
  });

  it("records refunds and chargebacks once each", async () => {
    const id = await place(customerId);
    await db.query("select public.mark_order_paid($1, 'cs_1', 'pi_1', 'ch_1', 7250)", [id]);
    const refund = (re: string, amount: number, total: number) =>
      db.query("select public.record_refund('pi_1', $1, $2, $3, $4, $5)", [
        re,
        amount,
        `fr_${re}`,
        150,
        total,
      ]);
    await refund("re_1", 1450, 1450);
    await refund("re_1", 1450, 1450);
    await refund("re_2", 1450, 2900);
    expect((await one("select refunded_cents from public.orders where id = $1", [id])).refunded_cents).toBe(
      2900,
    );
    await db.query("select public.record_dispute('pi_1', 'dp_1', 7250)");
    await db.query("select public.record_dispute('pi_1', 'dp_1', 7250)");
    expect(
      await rows(
        "select kind, sum(amount_cents)::int as total from public.ledger_entries where order_id = $1 group by kind order by kind",
        [id],
      ),
    ).toEqual([
      { kind: "charge", total: 7250 },
      { kind: "application_fee", total: -900 },
      { kind: "refund", total: -2900 },
      { kind: "application_fee_refund", total: 300 },
      { kind: "dispute", total: -7250 },
    ]);
  });

  it("cannot be called by signed-in users", async () => {
    const id = await place(customerId);
    for (const sql of [
      "select public.mark_order_paid($1, 'cs', 'pi', 'ch', 7250)",
      "select public.cancel_unpaid_order($1)",
    ]) {
      expect(await as(customerId, () => errorCode(db, sql, [id]))).toBe(INSUFFICIENT_PRIVILEGE);
    }
    expect(
      await as(customerId, () => errorCode(db, "select public.record_refund('pi', 're', 1, null, 0, 1)")),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
