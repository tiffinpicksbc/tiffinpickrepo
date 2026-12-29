import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Customers skip, pause, resume and cancel their own orders (milestone 4). Changes close 12 hours before a
// meal's window; cancelling refunds every meal not yet on its way.

let db: pg.Client;
let customerId: string;
let kitchenId: string;
let orderId: string;

const FAILED = "P0001";
const NOT_FOUND = "P0002";
const TODAY = "(now() at time zone 'America/Vancouver')::date";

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
const meals = (status?: string) =>
  rows(
    `select id, deliver_on::text, status from public.deliveries where order_id = $1 ${status ? "and status = $2" : ""}
     order by deliver_on`,
    status ? [orderId, status] : [orderId],
  );

beforeEach(async () => {
  await db.query("begin");
  customerId = await createUser(db);
  const ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, stripe_account_id)
       values ($1, 'Changes Kitchen', 'surrey', '+16045550177', 'approved', now(), current_date + 90, true, 'acct_t')
       returning id`,
      [ownerId],
    )
  ).id;
  await db.query("insert into public.vendor_zones values ($1, 'surrey')", [kitchenId]);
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
  const { id: planId } = await one(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'weekly', 'Week', 'Dal', 4, 6000) returning id`,
    [kitchenId],
  );
  orderId = await as(
    customerId,
    async () =>
      (
        await one(
          `select public.place_order($1, 'C', '+16045550100', 'surrey', '1 Test St', null, ${TODAY} + 3) as id`,
          [planId],
        )
      ).id,
  );
  await db.query("select public.mark_order_paid($1, 'cs', 'pi_changes', 'ch_changes', 6000)", [orderId]);
  // No cancellation notice, as for orders placed before 2026-12-25, so cancelling refunds every meal on any day of
  // the week (cancel-notice.test.ts covers the notice).
  await db.query("update public.orders set status = 'active', cancel_notice_weeks = null where id = $1", [
    orderId,
  ]);
});

describe("skip", () => {
  it("moves a skipped meal to the end of the plan", async () => {
    const before = await meals();
    const last = await as(
      customerId,
      async () => (await one("select public.skip_my_meal($1)::text as d", [before[0].id])).d,
    );
    const scheduled = await meals("scheduled");
    expect(scheduled).toHaveLength(4);
    expect(scheduled.map((m) => m.deliver_on)).not.toContain(before[0].deliver_on);
    expect(last > before[3].deliver_on).toBe(true);
  });

  it("closes 12 hours before the window, and only the customer can skip", async () => {
    const [first] = await meals();
    await db.query(
      `update public.deliveries set deliver_on = ${TODAY}, window_start = '00:00', window_end = '23:59' where id = $1`,
      [first.id],
    );
    expect(await as(customerId, () => errorCode(db, "select public.skip_my_meal($1)", [first.id]))).toBe(
      FAILED,
    );
    const [, second] = await meals();
    expect(
      await as(await createUser(db), () => errorCode(db, "select public.skip_my_meal($1)", [second.id])),
    ).toBe(NOT_FOUND);
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.skip_my_meal($1)", [second.id])).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("is refused when the kitchen has no open day left for the moved meal", async () => {
    await db.query(
      `insert into public.vendor_closed_dates (vendor_id, closed_on)
       select $1, d::date from generate_series(
         (select max(deliver_on) + 1 from public.deliveries where order_id = $2), ${TODAY} + 200, interval '1 day') d`,
      [kitchenId, orderId],
    );
    const [first] = await meals();
    expect(await as(customerId, () => errorCode(db, "select public.skip_my_meal($1)", [first.id]))).toBe(
      FAILED,
    );
    expect(await meals("skipped")).toHaveLength(0);
  });
});

describe("pause and resume", () => {
  it("pauses every changeable meal and schedules what is owed on resume", async () => {
    expect(
      await as(customerId, async () => (await one("select public.pause_my_order($1) as n", [orderId])).n),
    ).toBe(4);
    expect((await one("select status from public.orders where id = $1", [orderId])).status).toBe("paused");
    expect(await meals("scheduled")).toHaveLength(0);
    // Kitchen's earliest open day from 10 days out; days already skipped by this order are not reused.
    await as(customerId, () => db.query(`select public.resume_my_order($1, ${TODAY} + 10)`, [orderId]));
    const scheduled = await meals("scheduled");
    expect(scheduled).toHaveLength(4);
    const { from } = await one(`select (${TODAY} + 10)::text as from`);
    expect(scheduled[0].deliver_on).toBe(from);
    expect((await one("select status from public.orders where id = $1", [orderId])).status).toBe("active");
  });

  it("only pauses active plans and only resumes paused ones", async () => {
    expect(
      await as(customerId, () => errorCode(db, `select public.resume_my_order($1, ${TODAY} + 5)`, [orderId])),
    ).toBe(FAILED);
    await db.query("update public.orders set status = 'awaiting_kitchen' where id = $1", [orderId]);
    expect(await as(customerId, () => errorCode(db, "select public.pause_my_order($1)", [orderId]))).toBe(
      FAILED,
    );
  });
});

describe("cancel", () => {
  it("refunds everything when no meal has gone out", async () => {
    const r = await as(customerId, () => one("select * from public.cancel_my_order($1)", [orderId]));
    expect(r).toEqual({ refund_cents: 6000, payment_intent: "pi_changes", refund_id: null });
    expect(await meals("cancelled")).toHaveLength(4);
    // Calling again returns the same refund still owed, to retry the payment refund.
    expect(await as(customerId, () => one("select * from public.cancel_my_order($1)", [orderId]))).toEqual(r);
  });

  it("refunds every meal not yet delivered or on its way, including meals inside the cutoff", async () => {
    const all = await meals();
    await db.query("update public.deliveries set status = 'delivered' where id = $1", [all[0].id]);
    await db.query("update public.deliveries set status = 'out_for_delivery' where id = $1", [all[1].id]);
    await db.query("update public.deliveries set status = 'skipped' where id = $1", [all[2].id]);
    const r = await as(customerId, () => one("select * from public.cancel_my_order($1)", [orderId]));
    expect(r.refund_cents).toBe(3000); // 2 of 4 meals
    expect(
      await rows("select status from public.deliveries where order_id = $1 order by deliver_on", [orderId]),
    ).toEqual([
      { status: "delivered" },
      { status: "out_for_delivery" },
      { status: "cancelled" },
      { status: "cancelled" },
    ]);
  });

  it("shows the refund in My orders, and other customers cannot cancel", async () => {
    const { o } = await as(customerId, () => one("select public.my_order($1) as o", [orderId]));
    expect(o.refund_if_cancelled).toBe(6000);
    expect(o.deliveries.every((d: { changeable: boolean }) => d.changeable)).toBe(true);
    expect(
      await as(await createUser(db), () => errorCode(db, "select public.cancel_my_order($1)", [orderId])),
    ).toBe(NOT_FOUND);
    await db.query("update public.orders set status = 'declined' where id = $1", [orderId]);
    expect(await as(customerId, () => errorCode(db, "select public.cancel_my_order($1)", [orderId]))).toBe(
      FAILED,
    );
  });
});

describe("renewal reminders", () => {
  const due = () => rows("select order_id, can_reorder from public.renewal_reminders_due()");

  it("lists active plans whose last meal is at most 3 days away, until reminded", async () => {
    expect(await due()).toEqual([]);
    // Bring the meals forward so the last one is 2 days away.
    await db.query(
      `update public.deliveries d set deliver_on = ${TODAY} - 2 + n.rn::int
       from (select id, row_number() over (order by deliver_on) as rn from public.deliveries where order_id = $1) n
       where d.id = n.id`,
      [orderId],
    );
    await db.query(
      `update public.deliveries set status = 'delivered' where order_id = $1 and deliver_on < ${TODAY}`,
      [orderId],
    );
    expect(await due()).toEqual([{ order_id: orderId, can_reorder: true }]);
    await db.query("update public.plans set active = false where vendor_id = $1", [kitchenId]);
    expect(await due()).toEqual([{ order_id: orderId, can_reorder: false }]);
    await db.query("update public.orders set renewal_reminded_at = now() where id = $1", [orderId]);
    expect(await due()).toEqual([]);
  });

  it("is for the scheduled job only", async () => {
    expect(await as(customerId, () => errorCode(db, "select * from public.renewal_reminders_due()"))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });
});
