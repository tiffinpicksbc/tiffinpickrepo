import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Problems with a meal (milestone 6): customers report on their own meals once they have gone out; the
// kitchen sees reports on its orders and answers them (founder, 2026-12-22); admins can adjust a kitchen's payout.

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;
let kitchenId: string;
let orderId: string;
let deliveryIds: string[];

const FAILED = "P0001";
const NOT_FOUND = "P0002";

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
const REPORT = "select public.report_issue($1, 'quality', 'The dal was sour and cold.', null) as id";

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone) values ($1, 'Issue Kitchen', 'surrey',
       '+16045550188') returning id`,
      [ownerId],
    )
  ).id;
  orderId = (
    await one(
      `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
         delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents,
         total_cents, commission_bps, commission_cents, paid_at, stripe_payment_intent_id)
       values ($1, $2, (select id from test_plan), 'active', 2, 'C', '+16045550111', 'surrey', '1 Test St', current_date,
         4000, 0, 4000, 1500, 600, now(), 'pi_issue') returning id`,
      [customerId, kitchenId],
    )
  ).id;
  deliveryIds = (
    await rows(
      `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
       values ($1, $2, current_date - 1, '11:30', '13:30', 'delivered'),
              ($1, $2, current_date + 2, '11:30', '13:30', 'scheduled') returning id`,
      [orderId, kitchenId],
    )
  ).map((r) => r.id);
});

describe("reporting", () => {
  it("customers report a meal that went out, once, and see it with the kitchen and admins", async () => {
    const { id } = await as(customerId, () => one(REPORT, [deliveryIds[0]]));
    expect(await as(customerId, () => errorCode(db, REPORT, [deliveryIds[0]]))).toBe(FAILED);
    expect(await as(customerId, () => rows("select id from public.issues"))).toEqual([{ id }]);
    expect(await as(ownerId, () => rows("select id from public.issues"))).toEqual([{ id }]);
    expect(await as(adminId, () => rows("select id from public.issues"))).toEqual([{ id }]);
    expect(await as(await createUser(db), () => rows("select id from public.issues"))).toEqual([]);
  });

  it("refuses meals not out yet, other people's meals, old meals and photos outside the customer's folder", async () => {
    expect(await as(customerId, () => errorCode(db, REPORT, [deliveryIds[1]]))).toBe(FAILED);
    expect(await as(await createUser(db), () => errorCode(db, REPORT, [deliveryIds[0]]))).toBe(NOT_FOUND);
    expect(
      await as(customerId, () =>
        errorCode(
          db,
          "select public.report_issue($1, 'other', 'Something else went wrong.', 'someone/x.jpg')",
          [deliveryIds[0]],
        ),
      ),
    ).toBe(NOT_FOUND);
    await db.query("update public.deliveries set deliver_on = current_date - 30 where id = $1", [
      deliveryIds[0],
    ]);
    expect(await as(customerId, () => errorCode(db, REPORT, [deliveryIds[0]]))).toBe(FAILED);
    await actAs(db, "anon");
    expect(await errorCode(db, REPORT, [deliveryIds[0]])).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("nobody signed in writes issues directly", async () => {
    expect(
      await as(customerId, () =>
        errorCode(
          db,
          `insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
           values ($1, $2, $3, $4, 'other', 'Direct insert attempt')`,
          [orderId, deliveryIds[0], customerId, kitchenId],
        ),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("the kitchen answers", () => {
  const ANSWER = "select * from public.answer_issue($1, $2, $3)";

  it("refunds up to that meal's price, and the customer sees the answer", async () => {
    const { id } = await as(customerId, () => one(REPORT, [deliveryIds[0]]));
    expect(await as(ownerId, () => errorCode(db, ANSWER, [id, 2001, "Sorry"]))).toBe(FAILED);
    expect(await as(ownerId, () => one(ANSWER, [id, 2000, "Sorry about the dal"]))).toEqual({
      payment_intent: "pi_issue",
      refund_cents: 2000,
    });
    expect(
      await as(customerId, () =>
        one("select status, refund_cents, resolution_note from public.issues where id = $1", [id]),
      ),
    ).toEqual({ status: "resolved", refund_cents: 2000, resolution_note: "Sorry about the dal" });
    expect(await as(ownerId, () => errorCode(db, ANSWER, [id, 0, "Changed my mind"]))).toBe(FAILED);
    expect(await rows("select action from public.audit_log where target_id = $1", [id])).toContainEqual({
      action: "issue.answered",
    });
  });

  it("no refund needs a note for the customer", async () => {
    const { id } = await as(customerId, () => one(REPORT, [deliveryIds[0]]));
    expect(await as(ownerId, () => errorCode(db, ANSWER, [id, 0, ""]))).toBe(FAILED);
    await as(ownerId, () => db.query(ANSWER, [id, 0, "Delivered hot, photo attached"]));
    expect((await one("select status from public.issues where id = $1", [id])).status).toBe("rejected");
  });

  it("only that kitchen's owner answers; admins and customers can't", async () => {
    const { id } = await as(customerId, () => one(REPORT, [deliveryIds[0]]));
    for (const who of [customerId, adminId, await createUser(db, "vendor")]) {
      expect(await as(who, () => errorCode(db, ANSWER, [id, 100, "Refund"]))).toBe(NOT_FOUND);
    }
  });

  it("a meal marked failed becomes a problem for the kitchen to answer, once", async () => {
    await db.query(
      "update public.deliveries set status = 'failed', failure_reason = 'Car broke down' where id = $1",
      [deliveryIds[1]],
    );
    await db.query("update public.deliveries set status = 'failed' where id = $1", [deliveryIds[1]]);
    expect(
      await rows("select kind, description, status, customer_id from public.issues where delivery_id = $1", [
        deliveryIds[1],
      ]),
    ).toEqual([
      {
        kind: "missing",
        description: "Not delivered. The kitchen's reason: Car broke down",
        status: "open",
        customer_id: customerId,
      },
    ]);
  });
});

describe("kitchen money", () => {
  const RECORD =
    "select public.record_kitchen_money($1, $2, 'transfer_reversal', -500, 'trr_1', 'Chargeback on TP-1', $3)";

  it("only the server records reversals and transfers, once per Stripe object, audited", async () => {
    for (const who of [adminId, ownerId, customerId]) {
      expect(await as(who, () => errorCode(db, RECORD, [kitchenId, orderId, adminId]))).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
    await db.query("set local role service_role");
    await db.query(RECORD, [kitchenId, orderId, adminId]);
    await db.query(RECORD, [kitchenId, orderId, adminId]);
    await db.query("reset role");
    expect(
      await rows("select kind, amount_cents, note from public.ledger_entries where vendor_id = $1", [
        kitchenId,
      ]),
    ).toEqual([{ kind: "transfer_reversal", amount_cents: -500, note: "Chargeback on TP-1" }]);
    expect(await rows("select action from public.audit_log where target_id = $1", [kitchenId])).toEqual([
      { action: "ledger.transfer_reversal" },
    ]);
  });

  it("refuses other kinds, positive reversals and missing reasons", async () => {
    await db.query("set local role service_role");
    for (const [kind, amount, note] of [
      ["payout", -500, "Paid out to bank"],
      ["transfer_reversal", 500, "Wrong sign here"],
      ["adjustment", 500, "no"],
    ]) {
      expect(
        await errorCode(db, "select public.record_kitchen_money($1, null, $2, $3, 'tr_x', $4, null)", [
          kitchenId,
          kind,
          amount,
          note,
        ]),
      ).toBe("22023");
    }
  });
});

describe("photos", () => {
  it("customers upload into their own folder; the kitchen concerned and admins can read the photo", async () => {
    const path = `${customerId}/meal.jpg`;
    const put = (name: string) =>
      errorCode(
        db,
        "insert into storage.objects (bucket_id, name, owner_id) values ('issue-photos', $1, $2)",
        [name, customerId],
      );
    await actAs(db, { userId: customerId });
    expect(await put(path)).toBeNull();
    expect(await put(`${ownerId}/meal.jpg`)).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
    await as(customerId, () =>
      db.query("select public.report_issue($1, 'quality', 'Photo of the cold dal attached.', $2)", [
        deliveryIds[0],
        path,
      ]),
    );
    const files = `select name from storage.objects where bucket_id = 'issue-photos' and name = '${path}'`;
    expect(await as(customerId, () => rows(files))).toHaveLength(1);
    expect(await as(ownerId, () => rows(files))).toHaveLength(1);
    expect(await as(adminId, () => rows(files))).toHaveLength(1);
    expect(await as(await createUser(db, "vendor"), () => rows(files))).toHaveLength(0);
  });
});
