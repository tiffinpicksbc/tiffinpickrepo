import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Weekly payouts in advance and cancelling with notice (founder, 2026-12-25): kitchens are paid each Monday for that
// week's meals; a customer who cancels still gets the meals of the paid week (or the next one too, if the kitchen
// chose that), and the rest are refunded.

let db: pg.Client;
let customerId: string;
let ownerId: string;
let kitchenId: string;
let planId: string;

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
const START = "(now() at time zone 'America/Vancouver')::date + 3";
const place = (plan = planId) =>
  as(
    customerId,
    async () =>
      (
        await one(
          `select public.place_order($1, 'Asha Test', '+16045550123', 'surrey', '12 Test Ave', '', ${START}) as id`,
          [plan],
        )
      ).id as string,
  );
const addPlan = async (price: number) =>
  (
    await one(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Plan', 'Dal', 5, $2) returning id`,
      [kitchenId, price],
    )
  ).id as string;

beforeEach(async () => {
  await db.query("begin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, delivery_fee_cents, stripe_account_id)
       values ($1, 'Notice Kitchen', 'surrey', '+16045550166', 'approved', now(), current_date + 90, true, 250,
         'acct_test_notice')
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
  planId = await addPlan(12000);
});

/** A paid, accepted order whose 5 meals fall on these days after the end of this week (0 = this Sunday). */
async function acceptedOrder(days: number[]) {
  const id = await place();
  await db.query("update public.orders set status = 'active', paid_at = now() where id = $1", [id]);
  const meals = (
    await db.query("select id from public.deliveries where order_id = $1 order by deliver_on", [id])
  ).rows;
  // Out of the way first, so no move lands on a day another meal still has (one meal a day per order).
  await db.query("update public.deliveries set deliver_on = deliver_on + 1000 where order_id = $1", [id]);
  for (const [i, m] of meals.entries()) {
    await db.query("update public.deliveries set deliver_on = public.week_end() + $2::int where id = $1", [
      m.id,
      days[i],
    ]);
  }
  return id;
}
const cancel = (id: string) =>
  as(
    customerId,
    async () => (await one("select * from public.cancel_my_order($1)", [id])).refund_cents as number,
  );
const state = (id: string) =>
  one(
    `select o.status, o.cancel_ends_on = public.week_end(o.cancel_notice_weeks - 1) as ends_right,
            o.cancel_ends_on is not null as with_notice, o.cancel_refund_cents, public.meals_owed(o.id) as owed,
            (select count(*)::int from public.deliveries d where d.order_id = o.id and d.status = 'scheduled') as kept
       from public.orders o where o.id = $1`,
    [id],
  );

describe("cancelling with notice", () => {
  it("keeps this week's meals, refunds the rest, and nothing can be skipped or added after", async () => {
    const id = await acceptedOrder([0, 1, 2, 3, 8]);
    const preview = await as(customerId, async () => (await one("select public.my_order($1) as o", [id])).o);
    expect(preview).toMatchObject({ meals_kept_if_cancelled: 1, refund_if_cancelled: 9800 });
    // $122.50 paid for 5 meals (after the welcome credit): 4 refunded.
    expect(await cancel(id)).toBe(9800);
    expect(await state(id)).toEqual({
      status: "active",
      ends_right: true,
      with_notice: true,
      cancel_refund_cents: 9800,
      owed: 0,
      kept: 1,
    });
    // Asking again changes nothing.
    expect(await cancel(id)).toBe(9800);
    const after = await as(customerId, async () => (await one("select public.my_order($1) as o", [id])).o);
    expect(after.refund_if_cancelled).toBeNull();
    expect(after.refund_pending).toBe(false);
    expect(after.deliveries.every((d: { changeable: boolean }) => !d.changeable)).toBe(true);
    const meal = (
      await one("select id from public.deliveries where order_id = $1 and status = 'scheduled'", [id])
    ).id;
    expect(await errorCode(db, "update public.deliveries set status = 'skipped' where id = $1", [meal])).toBe(
      "P0001",
    );
    expect(
      await errorCode(
        db,
        `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
         values ($1, $2, public.week_end() + 20, '11:30', '13:30')`,
        [id, kitchenId],
      ),
    ).toBe("P0001");
  });

  it("this week and next, when the kitchen chose that", async () => {
    await as(ownerId, () => db.query("select public.set_cancel_notice($1, 2)", [kitchenId]));
    const id = await acceptedOrder([0, 1, 2, 3, 8]);
    expect(await cancel(id)).toBe(2450);
    expect(await state(id)).toMatchObject({ ends_right: true, kept: 4 });
  });

  it("cancels everything as before when no meal is left in the paid week", async () => {
    const id = await acceptedOrder([8, 9, 10, 11, 12]);
    expect(await cancel(id)).toBe(12250);
    expect(await state(id)).toMatchObject({ status: "cancelled", with_notice: false });
  });

  it("an order the kitchen hasn't accepted is cancelled in full", async () => {
    const id = await place();
    await db.query("update public.orders set status = 'awaiting_kitchen', paid_at = now() where id = $1", [
      id,
    ]);
    expect(await cancel(id)).toBe(12250);
    expect((await state(id)).status).toBe("cancelled");
  });

  it("the kitchen can't close a day with those last meals", async () => {
    const id = await acceptedOrder([0, 1, 2, 3, 8]);
    await cancel(id);
    expect(
      await errorCode(
        db,
        "insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, public.week_end())",
        [kitchenId],
      ),
    ).toBe("P0001");
  });

  it("only the owner sets the notice, to 1 or 2 weeks", async () => {
    expect(
      await as(customerId, () => errorCode(db, "select public.set_cancel_notice($1, 2)", [kitchenId])),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await as(ownerId, () => errorCode(db, "select public.set_cancel_notice($1, 3)", [kitchenId])),
    ).toBe("23514");
  });
});

describe("paid in advance", () => {
  it("a meal stops being held once its week starts", async () => {
    const id = await acceptedOrder([0, 8, 9, 10, 11]);
    await db.query(
      `insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id)
       values ($1, $2, 'charge', 12250, 'ch_notice'), ($1, $2, 'application_fee', -800, 'ch_notice')`,
      [kitchenId, id],
    );
    const p = await as(ownerId, () => one("select * from public.kitchen_payable($1)", [kitchenId]));
    // $114.50 for the kitchen over 5 meals ($22.90 a meal): this week's meal is free, 4 later meals held.
    expect(p).toMatchObject({ balance_cents: 11450, held_cents: 11450 - 2290 });
  });
});
