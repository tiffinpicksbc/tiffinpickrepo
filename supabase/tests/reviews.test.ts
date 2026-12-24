import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Reviews (milestone 6): one per order, only after a delivered meal; public without names; admins hide.

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;
let kitchenId: string;
let orderId: string;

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
const REVIEW = "select public.review_my_order($1, 5, 4, 3, 'Lovely dal') as id";

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone) values ($1, 'Review Kitchen', 'surrey',
       '+16045550177') returning id`,
      [ownerId],
    )
  ).id;
  orderId = (
    await one(
      `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
         delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents,
         total_cents, commission_bps, commission_cents, paid_at)
       values ($1, $2, (select id from test_plan), 'active', 2, 'Priya Sharma', '+16045550111', 'surrey', '1 Test St',
         current_date, 4000, 0, 4000, 1500, 600, now()) returning id`,
      [customerId, kitchenId],
    )
  ).id;
  await db.query(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
     values ($1, $2, current_date + 1, '11:30', '13:30', 'scheduled')`,
    [orderId, kitchenId],
  );
});

const deliverOne = () =>
  db.query("update public.deliveries set status = 'delivered' where order_id = $1", [orderId]);

describe("writing", () => {
  it("only after a delivered meal, once per order (a second review updates the first)", async () => {
    expect(await as(customerId, () => errorCode(db, REVIEW, [orderId]))).toBe("P0001");
    await deliverOne();
    const a = await as(customerId, () => one(REVIEW, [orderId]));
    const b = await as(customerId, () =>
      one("select public.review_my_order($1, 2, 2, 2, '') as id", [orderId]),
    );
    expect(b.id).toBe(a.id);
    expect(await one("select taste, comment, city from public.reviews where id = $1", [a.id])).toEqual({
      taste: 2,
      comment: null,
      city: "surrey",
    });
  });

  it("refuses other people's orders, bad ratings, anon and direct writes", async () => {
    await deliverOne();
    expect(await as(await createUser(db), () => errorCode(db, REVIEW, [orderId]))).toBe("P0002");
    expect(
      await as(customerId, () =>
        errorCode(db, "select public.review_my_order($1, 6, 4, 3, null)", [orderId]),
      ),
    ).toBe("P0001");
    expect(
      await as(customerId, () =>
        errorCode(
          db,
          `insert into public.reviews (order_id, vendor_id, customer_id, taste, portion, on_time, city)
           values ($1, $2, $3, 5, 5, 5, 'surrey')`,
          [orderId, kitchenId, customerId],
        ),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await actAs(db, "anon");
    expect(await errorCode(db, REVIEW, [orderId])).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.reviews")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("reading and hiding", () => {
  it("the customer, the kitchen and admins read it; strangers don't", async () => {
    await deliverOne();
    const { id } = await as(customerId, () => one(REVIEW, [orderId]));
    for (const who of [customerId, ownerId, adminId]) {
      expect(await as(who, () => rows("select id from public.reviews"))).toEqual([{ id }]);
    }
    expect(await as(await createUser(db, "vendor"), () => rows("select id from public.reviews"))).toEqual([]);
  });

  it("only admins hide a review, with a reason, and it is audited", async () => {
    await deliverOne();
    const { id } = await as(customerId, () => one(REVIEW, [orderId]));
    for (const who of [customerId, ownerId]) {
      expect(
        await as(who, () => errorCode(db, "select public.set_review_hidden($1, true, 'Rude words')", [id])),
      ).toBe(INSUFFICIENT_PRIVILEGE);
    }
    expect(
      await as(adminId, () => errorCode(db, "select public.set_review_hidden($1, true, '')", [id])),
    ).toBe("P0001");
    await as(adminId, () => db.query("select public.set_review_hidden($1, true, 'Rude words')", [id]));
    expect((await one("select hidden_reason from public.reviews where id = $1", [id])).hidden_reason).toBe(
      "Rude words",
    );
    expect(await rows("select action from public.audit_log where target_id = $1", [String(id)])).toEqual([
      { action: "review.hidden" },
    ]);
  });

  it("public functions show only visible reviews of listed kitchens, without names", async () => {
    await deliverOne();
    await as(customerId, () => one(REVIEW, [orderId]));
    await actAs(db, "anon");
    // This test kitchen is not listed (not approved), so nothing about it is public.
    expect(await rows("select * from public.kitchen_reviews('review-kitchen')")).toEqual([]);
    const sample = await rows("select * from public.kitchen_ratings()");
    expect(sample.every((r) => !("customer_name" in r))).toBe(true);
  });
});

describe("Tiffy's review summaries", () => {
  const SUMMARY = `insert into public.kitchen_review_summaries (vendor_id, summary, review_count, latest_review_at)
    values ($1, 'Customers like the dal and the portions.', 1, now())`;

  it("are dropped as soon as a review is hidden or its words change", async () => {
    await deliverOne();
    const { id } = await as(customerId, () => one(REVIEW, [orderId]));
    await db.query(SUMMARY, [kitchenId]);
    await as(adminId, () => db.query("select public.set_review_hidden($1, true, 'Rude words')", [id]));
    expect(
      await rows("select 1 from public.kitchen_review_summaries where vendor_id = $1", [kitchenId]),
    ).toEqual([]);

    await db.query(SUMMARY, [kitchenId]);
    await as(adminId, () => db.query("select public.set_review_hidden($1, false, '')", [id]));
    expect(
      await rows("select 1 from public.kitchen_review_summaries where vendor_id = $1", [kitchenId]),
    ).toEqual([]);

    await db.query(SUMMARY, [kitchenId]);
    await as(customerId, () =>
      db.query("select public.review_my_order($1, 5, 4, 3, 'Even better now')", [orderId]),
    );
    expect(
      await rows("select 1 from public.kitchen_review_summaries where vendor_id = $1", [kitchenId]),
    ).toEqual([]);
  });

  it("are read only through the public function, and only for listed kitchens", async () => {
    await db.query(SUMMARY, [kitchenId]);
    for (const who of [{ userId: ownerId }, { userId: adminId }, "anon" as const]) {
      await actAs(db, who);
      expect(await errorCode(db, "select * from public.kitchen_review_summaries")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      await db.query("reset role");
    }
    await actAs(db, "anon");
    // This test kitchen is not listed, so its summary isn't public.
    expect(await rows("select * from public.kitchen_review_summary('review-kitchen')")).toEqual([]);
    await db.query("reset role");
    expect(
      await errorCode(
        db,
        "insert into public.kitchen_review_summaries (vendor_id, summary, review_count, latest_review_at) values ($1, 'x', 1, now())",
        [kitchenId],
      ),
    ).toBe("23514");
  });
});
