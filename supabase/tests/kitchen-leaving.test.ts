import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// A kitchen leaves Tiffin Picks (founder, 2026-12-22): meals after its last day are cancelled and refunded at the
// order's price per meal, the kitchen is unlisted at once, and nothing is scheduled past the last day.

let db: pg.Client;
let customerId: string;
let kitchenId: string;
let orderId: string;
let ownerId: string;

const FAILED = "P0001";
const NOT_FOUND = "P0002";
const ADMINS_ONLY = "42501";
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
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, stripe_account_id)
       values ($1, 'Leaving Kitchen', 'surrey', '+16045550177', 'approved', now(), current_date + 90, true, 'acct_t')
       returning id`,
      [ownerId],
    )
  ).id;
  await db.query("insert into public.vendor_zones values ($1, 'surrey')", [kitchenId]);
  // Most tests leave within days; the notice rule has its own test.
  await db.query("update public.platform_settings set leaving_notice_days = 0");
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
  await db.query("select public.mark_order_paid($1, 'cs', 'pi_leave', 'ch_leave', 6000)", [orderId]);
  // No cancellation notice, as for orders placed before 2026-12-25, so cancelling refunds every meal on any day of
  // the week (cancel-notice.test.ts covers the notice).
  await db.query("update public.orders set status = 'active', cancel_notice_weeks = null where id = $1", [
    orderId,
  ]);
});

const leave = (lastDay: string, reason: string | null = null) =>
  as(ownerId, () => rows(`select * from public.leave_tiffin_picks(${lastDay}, $1)`, [reason]));

describe("leaving Tiffin Picks", () => {
  it("keeps meals up to the last day, cancels and refunds the rest, and unlists the kitchen", async () => {
    // The order's 4 meals run from today + 3 on consecutive days; keep the first two.
    const before = await meals();
    expect(before).toHaveLength(4);
    const result = await leave(`${TODAY} + 4`, "Moving away");
    expect(result).toEqual([{ order_id: orderId, refund_cents: 3000 }]);
    expect((await meals()).map((m) => m.status)).toEqual([
      "scheduled",
      "scheduled",
      "cancelled",
      "cancelled",
    ]);
    expect(
      await one(
        "select status, exit_cancelled_meals, exit_refund_cents, public.meals_owed(id) as owed from public.orders where id = $1",
        [orderId],
      ),
    ).toEqual({ status: "active", exit_cancelled_meals: 2, exit_refund_cents: 3000, owed: 0 });
    const kitchen = await one(
      "select leaving_reason, offers_catering, public.vendor_is_listed(v) as listed from public.vendors v where id = $1",
      [kitchenId],
    );
    expect(kitchen).toEqual({ leaving_reason: "Moving away", offers_catering: false, listed: false });
    // The customer sees it, and cancelling now refunds only the two meals left.
    const mine = await as(customerId, () => one("select public.my_order($1) as o", [orderId]));
    expect(mine.o).toMatchObject({ exit_refund_cents: 3000, refund_if_cancelled: 3000 });
    expect(mine.o.kitchen_leaving_on).toBeTruthy();
    // Leaving again is refused.
    expect(
      await as(ownerId, () => errorCode(db, `select * from public.leave_tiffin_picks(${TODAY} + 9)`)),
    ).toBe(FAILED);
  });

  it("cancels an order with every meal after the last day in full, and nothing moves past it", async () => {
    const result = await leave(TODAY);
    expect(result).toEqual([{ order_id: orderId, refund_cents: 6000 }]);
    expect(await one("select status from public.orders where id = $1", [orderId])).toEqual({
      status: "cancelled",
    });
    expect(
      await errorCode(
        db,
        `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
         values ($1, $2, ${TODAY} + 1, '11:30', '13:30')`,
        [orderId, kitchenId],
      ),
    ).toBe(FAILED);
  });

  it("refuses a last day in the past or too far out, and anyone but the owner", async () => {
    expect(
      await as(ownerId, () => errorCode(db, `select * from public.leave_tiffin_picks(${TODAY} - 1)`)),
    ).toBe(FAILED);
    expect(
      await as(ownerId, () => errorCode(db, `select * from public.leave_tiffin_picks(${TODAY} + 61)`)),
    ).toBe(FAILED);
    expect(
      await as(customerId, () => errorCode(db, `select * from public.leave_tiffin_picks(${TODAY} + 5)`)),
    ).toBe(NOT_FOUND);
    expect(
      await errorCode(db, "set local role anon; select * from public.leave_tiffin_picks(current_date)"),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("a skip that would move a meal past the last day is refused", async () => {
    await leave(`${TODAY} + 6`);
    const [first] = await meals("scheduled");
    expect(await as(customerId, () => errorCode(db, "select public.skip_my_meal($1)", [first.id]))).toBe(
      FAILED,
    );
  });

  it("needs the notice set in platform settings (7 days)", async () => {
    await db.query("update public.platform_settings set leaving_notice_days = 7");
    expect(
      await as(ownerId, () => errorCode(db, `select * from public.leave_tiffin_picks(${TODAY} + 6)`)),
    ).toBe(FAILED);
    expect(await leave(`${TODAY} + 7`)).toEqual([{ order_id: orderId, refund_cents: 0 }]);
  });

  it("an admin can undo leaving: the kitchen is listed again and can schedule past the old day", async () => {
    await leave(`${TODAY} + 4`);
    expect(
      await as(ownerId, () => errorCode(db, "select public.admin_cancel_kitchen_leaving($1)", [kitchenId])),
    ).toBe(ADMINS_ONLY);
    const adminId = await createUser(db, "admin");
    await as(adminId, () => db.query("select public.admin_cancel_kitchen_leaving($1)", [kitchenId]));
    expect(
      await one(
        "select leaving_on, public.vendor_is_listed(v) as listed from public.vendors v where id = $1",
        [kitchenId],
      ),
    ).toEqual({ leaving_on: null, listed: true });
    // Refunded meals stay cancelled; nothing stops new meals now.
    expect((await meals("cancelled")).length).toBe(2);
    expect(
      await as(adminId, () => errorCode(db, "select public.admin_cancel_kitchen_leaving($1)", [kitchenId])),
    ).toBe(FAILED);
  });
});
