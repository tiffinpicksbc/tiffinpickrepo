import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode } from "./helpers";

// Test kitchens work like any kitchen but never show in public lists; only admins set the flag.

let db: pg.Client;
let ownerId: string;
let kitchenId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
afterEach(async () => {
  await db.query("rollback");
});

beforeEach(async () => {
  await db.query("begin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await db.query(
      `insert into public.vendors (owner_id, business_name, slug, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, stripe_account_id)
       values ($1, 'Founder Test Kitchen', 'founder-test-kitchen', 'surrey', '+16045550177', 'approved', now(),
         current_date + 90, true, 'acct_test_kitchen') returning id`,
      [ownerId],
    )
  ).rows[0].id;
  await db.query("insert into public.vendor_zones values ($1, 'surrey')", [kitchenId]);
  await db.query(
    "insert into public.vendor_delivery_days select $1, d, '11:30', '13:30' from generate_series(1, 7) d",
    [kitchenId],
  );
  await db.query("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [
    kitchenId,
  ]);
  await db.query(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'weekly', 'Week', 'Dal', 5, 6000)`,
    [kitchenId],
  );
});

const inBrowse = async () =>
  (await db.query("select 1 from public.live_kitchens() where slug = 'founder-test-kitchen'")).rowCount;

it("an admin marks a test kitchen: hidden from browse, still reachable by its link and still listed", async () => {
  expect(await inBrowse()).toBe(1);
  expect(
    await (async () => {
      await actAs(db, { userId: ownerId });
      try {
        return await errorCode(db, "select public.set_kitchen_test($1, true)", [kitchenId]);
      } finally {
        await db.query("reset role");
      }
    })(),
  ).toBe("42501");
  // Kitchens can't write the column either.
  await actAs(db, { userId: ownerId });
  expect(await errorCode(db, "update public.vendors set is_test = false where id = $1", [kitchenId])).toBe(
    "42501",
  );
  await db.query("reset role");

  const adminId = await createUser(db, "admin");
  await actAs(db, { userId: adminId });
  await db.query("select public.set_kitchen_test($1, true)", [kitchenId]);
  await db.query("reset role");

  expect(await inBrowse()).toBe(0);
  const page = (await db.query("select public.live_kitchen('founder-test-kitchen') as k")).rows[0].k;
  expect(page).toMatchObject({ is_test: true, business_name: "Founder Test Kitchen" });
  expect(
    (
      await db.query("select public.vendor_is_listed(v) as listed from public.vendors v where id = $1", [
        kitchenId,
      ])
    ).rows[0].listed,
  ).toBe(true);
});
