import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode } from "./helpers";

// GST charged by kitchens that are registered for it (founder, 2026-12-24: each kitchen decides, in its portal).

let db: pg.Client;
let customerId: string;
let ownerId: string;
let kitchenId: string;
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
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
const START = "(now() at time zone 'America/Vancouver')::date + 3";
const place = (plan = planId) =>
  as(
    customerId,
    async () =>
      (
        await one(
          `select public.place_order($1, 'Asha Test', '+16045550123', 'surrey', '12 Test Ave', '', ${START}) as id`,
          [plan],
        )
      ).id as string,
  );
const order = (id: string) =>
  one(
    "select subtotal_cents, delivery_fee_cents, total_cents, commission_cents, credit_cents, tax_cents, tax_rate_bps, gst_number from public.orders where id = $1",
    [id],
  );
const addPlan = async (price: number) =>
  (
    await one(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Plan', 'Dal', 5, $2) returning id`,
      [kitchenId, price],
    )
  ).id as string;

beforeEach(async () => {
  await db.query("begin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, delivery_fee_cents, stripe_account_id)
       values ($1, 'GST Kitchen', 'surrey', '+16045550177', 'approved', now(), current_date + 90, true, 250,
         'acct_test_gst')
       returning id`,
      [ownerId],
    )
  ).id;
  await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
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
  planId = await addPlan(12000);
  // No automatic welcome credit here, so prices are the plain ones; one test adds a credit itself.
  await db.query("update public.platform_settings set launch_credit_cents = 0 where true");
});

const CHECK_VIOLATION = "23514";
const UPDATE_GST = "update public.vendors set charges_gst = $2, gst_number = $3 where id = $1";
const setGst = (userId: string, charges: boolean, number: string | null) =>
  as(userId, () => db.query(UPDATE_GST, [kitchenId, charges, number]));
const gstError = (userId: string, charges: boolean, number: string | null) =>
  as(userId, () => errorCode(db, UPDATE_GST, [kitchenId, charges, number]));

describe("kitchen GST", () => {
  it("adds nothing for a kitchen that doesn't charge GST", async () => {
    const o = await order(await place());
    expect(o).toMatchObject({
      subtotal_cents: 12000,
      delivery_fee_cents: 1250,
      tax_cents: 0,
      total_cents: 13250,
    });
    expect(o.gst_number).toBeNull();
  });

  it("adds 5% on food and delivery for a kitchen that charges it; commission stays on the food", async () => {
    await setGst(ownerId, true, "123456789RT0001");
    const preview = await as(
      customerId,
      async () => (await one(`select public.checkout_preview($1, ${START}) as p`, [planId])).p,
    );
    expect(preview).toMatchObject({ tax_cents: 663, total_cents: 13913 });
    const o = await order(await place());
    expect(o).toMatchObject({
      tax_cents: 663,
      total_cents: 13913,
      commission_cents: 1800,
      tax_rate_bps: 500,
      gst_number: "123456789RT0001",
    });
  });

  it("works out GST before a Tiffin Picks credit, so the kitchen's GST is on its full price", async () => {
    await setGst(ownerId, true, "123456789RT0001");
    await db.query(
      `insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
       values ($1, 'launch', 1000, 0, now() + interval '30 days')`,
      [customerId],
    );
    const o = await order(await place());
    expect(o).toMatchObject({
      credit_cents: 1000,
      tax_cents: 663,
      total_cents: 12913,
      commission_cents: 800,
    });
  });

  it("keeps an order's GST when the kitchen later switches it off", async () => {
    await setGst(ownerId, true, "123456789RT0001");
    const id = await place();
    await setGst(ownerId, false, "123456789RT0001");
    expect((await order(id)).tax_cents).toBe(663);
    expect((await order(await place())).tax_cents).toBe(0);
  });

  it("needs a properly shaped GST number to charge GST", async () => {
    expect(await gstError(ownerId, true, null)).toBe(CHECK_VIOLATION);
    expect(await gstError(ownerId, false, "123456789")).toBe(CHECK_VIOLATION);
  });

  it("only the kitchen's owner changes it", async () => {
    const other = await createUser(db, "vendor");
    const r = await setGst(other, true, "123456789RT0001");
    expect(r.rowCount).toBe(0);
    expect((await setGst(customerId, true, "123456789RT0001")).rowCount).toBe(0);
  });
});
