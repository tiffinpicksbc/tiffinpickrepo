import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Capacity limits with a waitlist, on the SAMPLE Surrey kitchen (listed in the local seed).

let db: pg.Client;
let customerId: string;
let kitchenId: string;
let ownerId: string;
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
const as = async (userId: string | "anon", sql: string, params: unknown[] = []) => {
  await actAs(db, userId === "anon" ? "anon" : { userId });
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.query("reset role");
  }
};
/** Full: every day the plan could use is closed. */
const fill = () =>
  db.query(
    `insert into public.vendor_closed_dates (vendor_id, closed_on, reason)
     select $1, public.vancouver_today() + d, 'Full' from generate_series(0, 120) d
     on conflict do nothing`,
    [kitchenId],
  );
const join = (userId: string) => as(userId, "select public.join_kitchen_waitlist($1) as id", [planId]);

beforeEach(async () => {
  await db.query("begin");
  ({ id: kitchenId, owner_id: ownerId } = await one(
    "select id, owner_id from public.vendors where business_name = 'SAMPLE Surrey Home Kitchen'",
  ));
  planId = (
    await one("select id from public.plans where vendor_id = $1 and active order by meals limit 1", [
      kitchenId,
    ])
  ).id;
  customerId = await createUser(db);
});

describe("joining a kitchen's waitlist", () => {
  it("is refused while the kitchen has room, so customers order instead", async () => {
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select public.join_kitchen_waitlist($1)", [planId])).toBe("P0001");
  });

  it("works once the kitchen is full, once per kitchen, and the customer sees only their own place", async () => {
    await fill();
    const [{ id }] = await join(customerId);
    const [{ id: again }] = await join(customerId);
    expect(again).toBe(id);
    const other = await createUser(db);
    await join(other);
    expect(await as(customerId, "select id from public.kitchen_waitlist")).toEqual([{ id }]);
  });

  it("needs a signed-in customer who is not the owner, and no one writes the table directly", async () => {
    await fill();
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.join_kitchen_waitlist($1)", [planId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await db.query("reset role");
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.join_kitchen_waitlist($1)", [planId])).toBe("P0001");
    expect(
      await errorCode(
        db,
        "insert into public.kitchen_waitlist (vendor_id, plan_id, customer_id) values ($1, $2, $3)",
        [kitchenId, planId, ownerId],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("can be left, and then joined again", async () => {
    await fill();
    const [{ id }] = await join(customerId);
    await as(customerId, "select public.leave_kitchen_waitlist($1)", [kitchenId]);
    const [{ id: next }] = await join(customerId);
    expect(next).not.toBe(id);
  });
});

describe("kitchens and the openings job", () => {
  it("the owner sees how many are waiting, nobody else does", async () => {
    await fill();
    await join(customerId);
    await join(await createUser(db));
    expect(await as(ownerId, "select public.kitchen_waitlist_count($1) as n", [kitchenId])).toEqual([
      { n: 2 },
    ]);
    expect(await as(ownerId, "select id from public.kitchen_waitlist")).toEqual([]);
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select public.kitchen_waitlist_count($1)", [kitchenId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("lists waiting customers once the plan fits again, oldest first, at most 5 per kitchen", async () => {
    await fill();
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const [{ id }] = await join(i === 0 ? customerId : await createUser(db));
      ids.push(id);
      await db.query(
        "update public.kitchen_waitlist set created_at = now() - make_interval(mins => $2) where id = $1",
        [id, 60 - i],
      );
    }
    await db.query("set local role service_role");
    expect((await db.query("select * from public.waitlist_openings()")).rowCount).toBe(0);
    await db.query("reset role");
    await db.query("delete from public.vendor_closed_dates where vendor_id = $1 and reason = 'Full'", [
      kitchenId,
    ]);
    await db.query("set local role service_role");
    const rows = (await db.query("select waitlist_id, kitchen_slug, plan_id from public.waitlist_openings()"))
      .rows;
    expect(rows.map((r) => r.waitlist_id)).toEqual(ids.slice(0, 5));
    expect(rows[0].plan_id).toBe(planId);
  });

  it("is for the server only", async () => {
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select * from public.waitlist_openings()")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("closes a customer's place when they order from the kitchen, so they are not emailed", async () => {
    await fill();
    const [{ id }] = await join(customerId);
    await db.query(
      `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
         delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
         commission_bps, commission_cents)
       values ($1, $2, (select id from test_plan), 'pending_payment', 1, 'C', '+16045550111', 'surrey', '1 Test St',
         public.vancouver_today(), 1000, 0, 1000, 1500, 150)`,
      [customerId, kitchenId],
    );
    expect(
      (await one("select left_at from public.kitchen_waitlist where id = $1", [id])).left_at,
    ).not.toBeNull();
    await db.query("delete from public.vendor_closed_dates where vendor_id = $1 and reason = 'Full'", [
      kitchenId,
    ]);
    await db.query("set local role service_role");
    expect(
      (await db.query("select * from public.waitlist_openings() where waitlist_id = $1", [id])).rowCount,
    ).toBe(0);
  });
});
