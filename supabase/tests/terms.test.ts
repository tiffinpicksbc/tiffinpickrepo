import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Commission and payout terms: platform defaults and per-kitchen overrides (Phase 2, milestone 1a).

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;
let otherOwnerId: string;
let kitchenId: string;
let otherKitchenId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  otherOwnerId = await createUser(db, "vendor");
  const insert = `insert into public.vendors (owner_id, business_name, base_city, phone)
                  values ($1, $2, 'surrey', '+16045550199') returning id`;
  kitchenId = (await db.query(insert, [ownerId, "Test Kitchen"])).rows[0].id;
  otherKitchenId = (await db.query(insert, [otherOwnerId, "Other Kitchen"])).rows[0].id;
});
afterEach(async () => {
  await db.query("rollback");
});

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
const terms = async (id: string) => (await rows("select * from public.vendor_terms($1)", [id]))[0];
/** Reads a kitchen's terms as an admin, then returns to the superuser for the next setup step. */
const termsAsAdmin = async (id: string) => {
  await actAs(db, { userId: adminId });
  const t = await terms(id);
  await db.query("reset role");
  return t;
};

describe("platform defaults", () => {
  it("start at 15% commission, paid weekly on Monday", async () => {
    expect(
      await rows(
        "select default_commission_bps, default_payout_frequency, default_payout_weekday from public.platform_settings",
      ),
    ).toEqual([
      { default_commission_bps: 1500, default_payout_frequency: "weekly", default_payout_weekday: 1 },
    ]);
  });

  it("can be read and changed by admins, as themselves", async () => {
    await actAs(db, { userId: adminId });
    expect(await rows("select id from public.platform_settings")).toHaveLength(1);
    const updated = await db.query(
      "update public.platform_settings set default_commission_bps = 1200, updated_by = $1",
      [adminId],
    );
    expect(updated.rowCount).toBe(1);
    expect(
      await errorCode(
        db,
        "update public.platform_settings set default_commission_bps = 1300, updated_by = $1",
        [customerId],
      ),
    ).toBe("42501");
  });

  it("reject a rate above 50%", async () => {
    expect(await errorCode(db, "update public.platform_settings set default_commission_bps = 5001")).toBe(
      "23514",
    );
  });

  it("cannot be added to or deleted", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "insert into public.platform_settings (id) values (true)")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await errorCode(db, "delete from public.platform_settings")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it.each(["customer", "owner"] as const)("are hidden from a %s, who cannot change them", async (who) => {
    await actAs(db, { userId: who === "customer" ? customerId : ownerId });
    expect(await rows("select * from public.platform_settings")).toEqual([]);
    const updated = await db.query("update public.platform_settings set default_commission_bps = 0");
    expect(updated.rowCount).toBe(0);
  });

  it("are hidden from anon", async () => {
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.platform_settings")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("kitchen terms", () => {
  it("fall back to the defaults, and an override wins", async () => {
    expect(await termsAsAdmin(kitchenId)).toMatchObject({
      commission_bps: 1500,
      commission_is_default: true,
      payout_frequency: "weekly",
      payout_weekday: 1,
    });
    await db.query(
      "update public.vendors set commission_bps = 1000, payout_frequency = 'monthly', payout_weekday = 5 where id = $1",
      [kitchenId],
    );
    expect(await termsAsAdmin(kitchenId)).toMatchObject({
      commission_bps: 1000,
      commission_is_default: false,
      payout_frequency: "monthly",
      payout_weekday: 5,
    });
    // Changing the default moves kitchens without their own rate only.
    await db.query("update public.platform_settings set default_commission_bps = 1800");
    expect((await termsAsAdmin(kitchenId)).commission_bps).toBe(1000);
    expect((await termsAsAdmin(otherKitchenId)).commission_bps).toBe(1800);
  });

  it("can be changed by admins", async () => {
    await actAs(db, { userId: adminId });
    const updated = await db.query(
      "update public.vendors set commission_bps = 900, terms_note = 'Launch offer' where id = $1",
      [kitchenId],
    );
    expect(updated.rowCount).toBe(1);
    expect((await terms(kitchenId)).commission_bps).toBe(900);
  });

  it("are visible to the kitchen's owner, but not another kitchen's", async () => {
    await actAs(db, { userId: ownerId });
    expect((await terms(kitchenId)).commission_bps).toBe(1500);
    expect(await terms(otherKitchenId)).toBeUndefined();
    expect(await rows("select id from public.vendors")).toEqual([{ id: kitchenId }]);
  });

  it("cannot be changed by the kitchen's owner", async () => {
    await actAs(db, { userId: ownerId });
    expect(
      await errorCode(db, "update public.vendors set commission_bps = 0 where id = $1", [kitchenId]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await errorCode(db, "update public.vendors set status = 'approved' where id = $1", [kitchenId]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("stay admin-only even if a kitchen could update its own row", async () => {
    // Simulates a later migration that lets owners edit their profile columns.
    await db.query(
      "create policy probe on public.vendors for update to authenticated using (owner_id = (select auth.uid()))",
    );
    await actAs(db, { userId: ownerId });
    expect(
      await errorCode(db, "update public.vendors set commission_bps = 0 where id = $1", [kitchenId]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("are hidden from customers and anon", async () => {
    await actAs(db, { userId: customerId });
    expect(await rows("select * from public.vendors")).toEqual([]);
    expect(await terms(kitchenId)).toBeUndefined();
    await db.query("reset role");
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.vendors")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.vendor_terms($1)", [kitchenId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("reject an override above 50% and a weekday outside 1 to 7", async () => {
    expect(
      await errorCode(db, "update public.vendors set commission_bps = 6000 where id = $1", [kitchenId]),
    ).toBe("23514");
    expect(
      await errorCode(db, "update public.vendors set payout_weekday = 0 where id = $1", [kitchenId]),
    ).toBe("23514");
  });
});

describe("new-kitchen protections", () => {
  it("default to a 10% reserve for 60 days, first payout after 14 days, 25 orders a day", async () => {
    expect(await termsAsAdmin(kitchenId)).toMatchObject({
      reserve_bps: 1000,
      new_kitchen_days: 60,
      first_payout_delay_days: 14,
      new_kitchen_daily_order_limit: 25,
      new_kitchen_until: null, // not approved yet
      protections_are_default: true,
    });
  });

  it("can be overridden per kitchen, and 0 removes the order limit", async () => {
    await db.query(
      `update public.vendors set reserve_bps = 500, new_kitchen_days = 30, first_payout_delay_days = 7,
              new_kitchen_daily_order_limit = 0, first_approved_at = '2027-01-10T20:00:00Z'
       where id = $1`,
      [kitchenId],
    );
    const t = await termsAsAdmin(kitchenId);
    expect(t).toMatchObject({
      reserve_bps: 500,
      new_kitchen_days: 30,
      first_payout_delay_days: 7,
      new_kitchen_daily_order_limit: null,
      protections_are_default: false,
    });
    // 10 Jan 2027 12:00 in Vancouver, plus 30 days.
    expect(t.new_kitchen_until.toISOString().slice(0, 10)).toBe("2027-02-09");
  });

  it("platform defaults can be changed by admins", async () => {
    await actAs(db, { userId: adminId });
    const r = await db.query(
      `update public.platform_settings set default_reserve_bps = 0, default_new_kitchen_daily_order_limit = null,
              updated_by = $1`,
      [adminId],
    );
    expect(r.rowCount).toBe(1);
  });

  it("cannot be changed by the kitchen's owner, even its first approval date", async () => {
    await actAs(db, { userId: ownerId });
    for (const column of [
      "reserve_bps = 0",
      "new_kitchen_days = 0",
      "first_payout_delay_days = 0",
      "new_kitchen_daily_order_limit = 0",
      "first_approved_at = now() - interval '1 year'",
    ]) {
      expect(await errorCode(db, `update public.vendors set ${column} where id = $1`, [kitchenId])).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
  });

  it("reject out-of-range values", async () => {
    for (const bad of [
      "reserve_bps = 6000",
      "new_kitchen_days = 400",
      "first_payout_delay_days = 61",
      "new_kitchen_daily_order_limit = -1",
    ]) {
      expect(await errorCode(db, `update public.vendors set ${bad} where id = $1`, [kitchenId])).toBe(
        "23514",
      );
    }
  });
});
