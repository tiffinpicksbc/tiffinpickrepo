import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Commission by who found the customer (settings) and the kitchen rule book (admin only, shared one kitchen at a time).

let db: pg.Client;
let adminId: string;
let ownerId: string;
let otherOwnerId: string;
let kitchenId: string;
let otherKitchenId: string;

const COPY = "Shared copy: 15% on customers we found, 5% on your own customers.";
const BODY =
  "Kitchen rule book\n\nCommission on customers we found: {found_rate}. Your own customers: {own_rate}.";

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
  otherOwnerId = await createUser(db, "vendor");
  const kitchen = (owner: string, name: string) =>
    db.query(
      `insert into public.vendors (owner_id, business_name, base_city, phone) values ($1, $2, 'surrey', '+16045550155')
       returning id`,
      [owner, name],
    );
  kitchenId = (await kitchen(ownerId, "Rule Book Kitchen")).rows[0].id;
  otherKitchenId = (await kitchen(otherOwnerId, "Other Rule Book Kitchen")).rows[0].id;
});
afterEach(async () => {
  await db.query("rollback");
});

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];
const as = async <T>(userId: string, run: () => Promise<T>) => {
  await actAs(db, { userId });
  try {
    return await run();
  } finally {
    await db.query("reset role");
  }
};

describe("commission model settings", () => {
  it("start at 15% for 2 months, then 10%, 5% for a kitchen's own customers and a $5 welcome credit", async () => {
    const s = await one("select * from public.platform_settings");
    expect(s.default_commission_bps).toBe(1500);
    expect(s.found_intro_months).toBe(2);
    expect(s.found_later_commission_bps).toBe(1000);
    expect(s.own_customer_commission_bps).toBe(500);
    expect(s.kitchen_link_days).toBe(30);
    expect(s.own_claim_days).toBe(14);
    expect(s.own_welcome_credit_cents).toBe(500);
  });

  it("only admins change them, and the change is audited", async () => {
    const call = "select public.set_commission_model(3, 1200, 400, 45, 10, 300)";
    expect(await as(ownerId, () => errorCode(db, call))).toBe(INSUFFICIENT_PRIVILEGE);
    await actAs(db, "anon");
    expect(await errorCode(db, call)).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");

    await as(adminId, () => db.query(call));
    const s = await one("select * from public.platform_settings");
    expect([s.found_intro_months, s.found_later_commission_bps, s.own_customer_commission_bps]).toEqual([
      3, 1200, 400,
    ]);
    expect([s.kitchen_link_days, s.own_claim_days, s.own_welcome_credit_cents]).toEqual([45, 10, 300]);
    const audit = await one(
      "select actor_id, metadata from public.audit_log where action = 'set_commission_model' order by created_at desc limit 1",
    );
    expect(audit.actor_id).toBe(adminId);
    expect(audit.metadata.own_bps).toBe(400);
  });

  it("refuses numbers outside the ranges", async () => {
    expect(
      await as(adminId, () => errorCode(db, "select public.set_commission_model(2, 6000, 500, 30, 14, 500)")),
    ).toBe("23514");
    expect(
      await as(adminId, () => errorCode(db, "select public.set_commission_model(2, 1000, 500, 0, 14, 500)")),
    ).toBe("23514");
  });
});

describe("kitchen rule book", () => {
  it("only admins save versions and read them", async () => {
    expect(await as(ownerId, () => errorCode(db, "select public.save_kitchen_rule_book($1)", [BODY]))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    const v1 = await as(
      adminId,
      async () => (await one("select public.save_kitchen_rule_book($1) as v", [BODY])).v,
    );
    const v2 = await as(
      adminId,
      async () => (await one("select public.save_kitchen_rule_book($1) as v", [BODY])).v,
    );
    expect([v1, v2]).toEqual([1, 2]);
    expect(
      await as(adminId, async () => (await db.query("select * from public.kitchen_rule_books")).rowCount),
    ).toBe(2);
    expect(
      await as(ownerId, async () => (await db.query("select * from public.kitchen_rule_books")).rowCount),
    ).toBe(0);
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.kitchen_rule_books")).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
    expect(
      await as(adminId, () =>
        errorCode(db, "insert into public.kitchen_rule_books (version, body) values (9, $1)", [BODY]),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("is shared with one kitchen, whose owner alone reads that copy", async () => {
    await as(adminId, () => db.query("select public.save_kitchen_rule_book($1)", [BODY]));
    const owner = await as(
      adminId,
      async () => (await one("select public.share_kitchen_rule_book($1, 1, $2) as o", [kitchenId, COPY])).o,
    );
    expect(owner).toBe(ownerId);
    const mine = await as(
      ownerId,
      async () => (await db.query("select body from public.kitchen_rule_book_shares")).rows,
    );
    expect(mine).toEqual([{ body: COPY }]);
    expect(
      await as(
        otherOwnerId,
        async () => (await db.query("select * from public.kitchen_rule_book_shares")).rowCount,
      ),
    ).toBe(0);
    expect(
      await as(ownerId, () =>
        errorCode(db, "select public.share_kitchen_rule_book($1, 1, $2)", [otherKitchenId, COPY]),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    const audit = await one(
      "select target_id from public.audit_log where action = 'share_kitchen_rule_book' order by created_at desc limit 1",
    );
    expect(audit.target_id).toBe(kitchenId);
  });

  it("refuses a kitchen that doesn't exist or a version never saved", async () => {
    expect(
      await as(adminId, () =>
        errorCode(db, "select public.share_kitchen_rule_book(gen_random_uuid(), 1, $1)", [COPY]),
      ),
    ).toBe("P0002");
    expect(
      await as(adminId, () =>
        errorCode(db, "select public.share_kitchen_rule_book($1, 7, $2)", [kitchenId, COPY]),
      ),
    ).toBe("23503");
  });
});
