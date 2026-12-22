import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser } from "./helpers";

// Holidays skipped automatically: closing a date moves meals already booked on it to the end of the plan.

let db: pg.Client;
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
const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
const TODAY = "public.vancouver_today()";

async function order(status: string, offsets: number[]) {
  const { id } = await one(
    `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
       commission_bps, commission_cents, paid_at)
     values ($1, $2, (select id from test_plan), $3, $4, 'C', '+16045550111', 'surrey', '1 Test St', ${TODAY}, 3000, 0, 3000,
       1500, 450, now()) returning id`,
    [await createUser(db), kitchenId, status, offsets.length],
  );
  await db.query(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
     select $1, $2, ${TODAY} + d, '11:30', '13:30' from unnest($3::int[]) d`,
    [id, kitchenId, offsets],
  );
  return id as string;
}
const meals = (orderId: string) =>
  rows(
    `select deliver_on - ${TODAY} as day, status, kitchen_closed from public.deliveries where order_id = $1
     order by deliver_on`,
    [orderId],
  );
const closeDay = async (offset: number) => {
  await actAs(db, { userId: ownerId });
  await db.query(
    `insert into public.vendor_closed_dates (vendor_id, closed_on, reason) values ($1, ${TODAY} + $2::int, 'Diwali')`,
    [kitchenId, offset],
  );
  await db.query("reset role");
};

beforeEach(async () => {
  await db.query("begin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, daily_capacity)
       values ($1, 'Holiday Kitchen', 'surrey', '+16045550144', 'draft', 20) returning id`,
      [ownerId],
    )
  ).id;
  await db.query(
    `insert into public.vendor_delivery_days (vendor_id, weekday, window_start, window_end)
     select $1, d, '11:30', '13:30' from generate_series(1, 7) d`,
    [kitchenId],
  );
});

describe("closing a date", () => {
  it("skips the meals booked that day and adds each one back after the plan's last meal", async () => {
    const id = await order("active", [3, 4, 5]);
    await closeDay(4);
    expect(await meals(id)).toEqual([
      { day: 3, status: "scheduled", kitchen_closed: false },
      { day: 4, status: "skipped", kitchen_closed: true },
      { day: 5, status: "scheduled", kitchen_closed: false },
      { day: 6, status: "scheduled", kitchen_closed: false },
    ]);
  });

  it("leaves paused or cancelled orders, other days and meals already out alone", async () => {
    const paused = await order("paused", [4]);
    const active = await order("active", [2, 4]);
    await db.query(
      `update public.deliveries set status = 'out_for_delivery' where order_id = $1 and deliver_on = ${TODAY} + 2`,
      [active],
    );
    await closeDay(2);
    expect(await meals(paused)).toEqual([{ day: 4, status: "scheduled", kitchen_closed: false }]);
    expect((await meals(active)).map((m) => m.status)).toEqual(["out_for_delivery", "scheduled"]);
  });

  it("never moves a meal onto another closed day", async () => {
    await closeDay(6);
    const id = await order("active", [4, 5]);
    await closeDay(5);
    expect((await meals(id)).filter((m) => m.status === "scheduled").map((m) => m.day)).toEqual([4, 7]);
  });
  it("still closes the day when there is no room for the meal yet; the meal stays owed", async () => {
    const id = await order("active", [3]);
    await db.query("update public.vendors set daily_capacity = 1 where id = $1", [kitchenId]);
    const filler = await order("active", [4]);
    await db.query(
      `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
       select $1, $2, ${TODAY} + d, '11:30', '13:30' from generate_series(5, 130) d`,
      [filler, kitchenId],
    );
    await closeDay(3);
    expect(await meals(id)).toEqual([{ day: 3, status: "skipped", kitchen_closed: true }]);
    expect(await one("select public.meals_owed($1) as owed", [id])).toEqual({ owed: 1 });
  });
});
