import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// The payout run (milestone 6): what a kitchen can be paid (balance - held - reserve, after the first-payout date),
// drafts on the kitchen's schedule, admin approval and bank failures.

let db: pg.Client;
let adminId: string;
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
async function asServer<T>(fn: () => Promise<T>): Promise<T> {
  await db.query("set local role service_role");
  await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
const payable = () => as(ownerId, () => one("select * from public.kitchen_payable($1)", [kitchenId]));

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, stripe_account_id, payouts_enabled,
         payout_weekday)
       values ($1, 'Payout Kitchen', 'surrey', '+16045550166', 'acct_payout_test', true,
         extract(isodow from public.vancouver_today())) returning id`,
      [ownerId],
    )
  ).id;
  // 4 meals for $40, 15% commission on it: $34 for the kitchen, $8.50 a meal.
  orderId = (
    await one(
      `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
         delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents,
         total_cents, commission_bps, commission_cents, paid_at)
       values ($1, $2, (select id from test_plan), 'active', 4, 'C', '+16045550111', 'surrey', '1 Test St',
         current_date - 30, 4000, 0, 4000, 1500, 600, now()) returning id`,
      [await createUser(db), kitchenId],
    )
  ).id;
  await db.query(
    `insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id)
     values ($1, $2, 'charge', 4000, 'ch_payout'), ($1, $2, 'application_fee', -600, 'ch_payout'),
            ($1, $2, 'dispute', -4000, 'dp_payout')`,
    [kitchenId, orderId],
  );
  await db.query(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
     select $1, $2, case when n = 0 then current_date - 30 else public.week_end() + n end, '11:30', '13:30',
       (case when n = 0 then 'delivered' else 'scheduled' end)::public.delivery_status
     from generate_series(0, 3) n`,
    [orderId, kitchenId],
  );
});

describe("what a kitchen can be paid", () => {
  it("pays delivered meals only; disputes are records, not deductions", async () => {
    expect(await payable()).toMatchObject({
      balance_cents: 3400,
      held_cents: 2550,
      reserve_cents: 0,
      payable_cents: 850,
    });
    await db.query("update public.deliveries set status = 'delivered' where order_id = $1", [orderId]);
    expect((await payable()).payable_cents).toBe(3400);
  });

  it("keeps a failed meal held, and money taken back off the payable", async () => {
    await db.query(
      "update public.deliveries set status = 'failed' where order_id = $1 and status = 'scheduled'",
      [orderId],
    );
    // Each failed meal is a problem for the kitchen to answer: held, and no payout until it answers.
    expect(await payable()).toMatchObject({ held_cents: 2550, payable_cents: 0, open_issues: 3 });
    await db.query("update public.issues set status = 'rejected', resolved_at = now() where order_id = $1", [
      orderId,
    ]);
    // Answered (here, no refund): the failed meals are settled and no longer held.
    expect(await payable()).toMatchObject({ held_cents: 0, payable_cents: 3400, open_issues: 0 });
    await db.query(
      `insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id)
       values ($1, null, 'transfer_reversal', -300, 'trr_1')`,
      [kitchenId],
    );
    expect((await payable()).payable_cents).toBe(3100);
  });

  it("pays nothing while a customer's problem report is unanswered", async () => {
    const d = await one(
      "select d.id, o.customer_id from public.deliveries d join public.orders o on o.id = d.order_id where d.order_id = $1 and d.status = 'delivered' limit 1",
      [orderId],
    );
    await db.query(
      `insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
       values ($1, $2, $3, $4, 'quality', 'The dal was sour and cold.')`,
      [orderId, d.id, d.customer_id, kitchenId],
    );
    expect(await payable()).toMatchObject({ payable_cents: 0, open_issues: 1 });
  });

  it("holds the reserve while the kitchen is new, and pays nothing before the first-payout date", async () => {
    await db.query("update public.vendors set first_approved_at = now() - interval '40 days' where id = $1", [
      kitchenId,
    ]);
    expect(await payable()).toMatchObject({ reserve_cents: 85, payable_cents: 765 });
    await db.query(
      "update public.deliveries set deliver_on = current_date - 3 where status = 'delivered' and order_id = $1",
      [orderId],
    );
    expect((await payable()).payable_cents).toBe(0);
  });

  it("only the owner, admins and the server may ask", async () => {
    expect(
      (await as(adminId, () => one("select * from public.kitchen_payable($1)", [kitchenId]))).payable_cents,
    ).toBe(850);
    expect(
      await as(await createUser(db, "vendor"), () =>
        errorCode(db, "select * from public.kitchen_payable($1)", [kitchenId]),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.kitchen_payable($1)", [kitchenId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });
});

describe("the payout run", () => {
  it("drafts once on the kitchen's weekday; an admin approves; a bank failure puts it back", async () => {
    expect(await asServer(() => one("select public.prepare_payouts() as n"))).toEqual({
      n: expect.any(Number),
    });
    expect(await asServer(() => one("select public.prepare_payouts() as n"))).toEqual({ n: 0 });
    const draft = await one("select id, amount_cents, status from public.payouts where vendor_id = $1", [
      kitchenId,
    ]);
    expect(draft).toMatchObject({ amount_cents: 850, status: "draft" });
    expect(await as(ownerId, () => rows("select id from public.payouts"))).toEqual([{ id: draft.id }]);

    expect(
      await as(ownerId, () => errorCode(db, "select * from public.approve_payout($1)", [draft.id])),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await as(adminId, () => one("select * from public.approve_payout($1)", [draft.id]))).toEqual({
      stripe_account_id: "acct_payout_test",
      amount_cents: 850,
    });
    expect(
      await as(adminId, () =>
        errorCode(db, "select public.record_payout($1, 'po_1', 850, $2)", [draft.id, adminId]),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await asServer(() => db.query("select public.record_payout($1, 'po_1', 850, $2)", [draft.id, adminId]));
    await asServer(() => db.query("select public.record_payout($1, 'po_1', 850, $2)", [draft.id, adminId]));
    expect((await payable()).payable_cents).toBe(0);
    expect(
      await as(adminId, () => errorCode(db, "select * from public.approve_payout($1)", [draft.id])),
    ).toBe("P0001");

    expect(
      await asServer(() => one("select public.record_payout_failed('po_1', 'account_closed') as ok")),
    ).toEqual({
      ok: true,
    });
    expect((await payable()).payable_cents).toBe(850);
    expect((await one("select status from public.payouts where id = $1", [draft.id])).status).toBe("failed");
  });

  it("skips need a reason and an admin; a kitchen not due today gets no draft", async () => {
    await asServer(() => db.query("select public.prepare_payouts()"));
    const { id } = await one("select id from public.payouts where vendor_id = $1", [kitchenId]);
    expect(await as(ownerId, () => errorCode(db, "select public.skip_payout($1, 'Checking')", [id]))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await as(adminId, () => errorCode(db, "select public.skip_payout($1, '')", [id]))).toBe("P0001");
    await as(adminId, () => db.query("select public.skip_payout($1, 'Checking a complaint')", [id]));
    expect((await one("select status from public.payouts where id = $1", [id])).status).toBe("skipped");

    await db.query("delete from public.payouts where vendor_id = $1", [kitchenId]);
    await db.query(
      "update public.vendors set payout_weekday = (extract(isodow from public.vancouver_today())::int % 7) + 1 where id = $1",
      [kitchenId],
    );
    await asServer(() => db.query("select public.prepare_payouts()"));
    expect(await rows("select id from public.payouts where vendor_id = $1", [kitchenId])).toEqual([]);
  });

  it("nobody signed in writes payouts or runs the drafting", async () => {
    expect(await as(adminId, () => errorCode(db, "select public.prepare_payouts()"))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(
      await as(adminId, () =>
        errorCode(
          db,
          `insert into public.payouts (vendor_id, run_on, balance_cents, held_cents, reserve_cents, amount_cents)
           values ($1, current_date, 1, 0, 0, 1)`,
          [kitchenId],
        ),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
