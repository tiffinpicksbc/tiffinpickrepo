import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Stripe webhook events and the kitchen's Stripe columns (Phase 2, milestone 1c).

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
beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await db.query(
      `insert into public.vendors (owner_id, business_name, base_city, phone)
       values ($1, 'Stripe Test Kitchen', 'surrey', '+16045550111') returning id`,
      [ownerId],
    )
  ).rows[0].id;
  await db.query(
    `insert into public.stripe_events (id, type, account, livemode)
     values ('evt_test_1', 'v2.core.account.updated', 'acct_test_1', false)`,
  );
});
afterEach(async () => {
  await db.query("rollback");
});

describe("stripe_events", () => {
  it("are readable by admins only", async () => {
    await actAs(db, { userId: adminId });
    expect((await db.query("select id from public.stripe_events where id = 'evt_test_1'")).rowCount).toBe(1);
    await db.query("reset role");
    await actAs(db, { userId: ownerId });
    expect((await db.query("select id from public.stripe_events")).rowCount).toBe(0);
    await db.query("reset role");
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.stripe_events")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot be written by signed-in users, admins included", async () => {
    for (const userId of [adminId, ownerId]) {
      await actAs(db, { userId });
      expect(
        await errorCode(
          db,
          "insert into public.stripe_events (id, type, livemode) values ('evt_forged', 'account.updated', false)",
        ),
      ).toBe(INSUFFICIENT_PRIVILEGE);
      expect(await errorCode(db, "update public.stripe_events set processed_at = now()")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      await db.query("reset role");
    }
  });

  it("are stored once each", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.stripe_events (id, type, livemode) values ('evt_test_1', 'account.updated', false)",
      ),
    ).toBe("23505");
    expect(
      await errorCode(db, "insert into public.stripe_events (id, type, livemode) values ('bad', 'x', false)"),
    ).toBe("23514");
  });
});

describe("kitchen Stripe columns", () => {
  it("cannot be set by the kitchen owner", async () => {
    await actAs(db, { userId: ownerId });
    expect(
      await errorCode(db, "update public.vendors set payouts_enabled = true where id = $1", [kitchenId]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await errorCode(db, "update public.vendors set stripe_account_id = 'acct_x' where id = $1", [
        kitchenId,
      ]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("Stripe-driven audit entries", () => {
  it("can be written by the server (service role) with no actor", async () => {
    await db.query("set local role service_role");
    await db.query(
      `insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
       values (null, 'stripe_payout_failed', 'vendors', $1, '{"payout": "po_test"}')`,
      [kitchenId],
    );
    await db.query("reset role");
    expect(
      (await db.query("select action from public.audit_log where target_id = $1", [kitchenId])).rows,
    ).toEqual([{ action: "stripe_payout_failed" }]);
  });
});
