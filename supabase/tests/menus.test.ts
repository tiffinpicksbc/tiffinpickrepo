import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Menus, plans and delivery settings (Phase 2, milestone 2).

let db: pg.Client;
let adminId: string;
let ownerId: string;
let otherOwnerId: string;
let customerId: string;
let kitchenId: string;
let otherKitchenId: string;

const CHECK = "23514";
const FOREIGN_KEY = "23503";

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
  customerId = await createUser(db);
  const insert = `insert into public.vendors (owner_id, business_name, base_city, phone)
                  values ($1, $2, 'surrey', '+16045550144') returning id`;
  kitchenId = (await db.query(insert, [ownerId, "Menu Kitchen"])).rows[0].id;
  otherKitchenId = (await db.query(insert, [otherOwnerId, "Other Kitchen"])).rows[0].id;
});
afterEach(async () => {
  await db.query("rollback");
});

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
const addDish = (vendorId: string, name = "Dal makhani", extra = "") =>
  db.query(
    `insert into public.menu_items (vendor_id, name, diets, allergens_contains ${extra ? ", allergens_may_contain" : ""})
     values ($1, $2, '{veg}', '{milk}' ${extra ? `, '${extra}'` : ""}) returning id`,
    [vendorId, name],
  );

describe("dishes", () => {
  it("owners add, edit and hide their own dishes", async () => {
    await as(ownerId, async () => {
      const id = (await addDish(kitchenId)).rows[0].id;
      await db.query("update public.menu_items set name = 'Dal tadka', diets = '{veg,jain}' where id = $1", [
        id,
      ]);
      await db.query("update public.menu_items set deleted_at = now() where id = $1", [id]);
      expect(await rows("select name, diets from public.menu_items where id = $1", [id])).toEqual([
        { name: "Dal tadka", diets: ["veg", "jain"] },
      ]);
      expect(await errorCode(db, "delete from public.menu_items where id = $1", [id])).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    });
  });

  it("cannot be added to or seen in another kitchen", async () => {
    await as(ownerId, async () => {
      expect(
        await errorCode(
          db,
          "insert into public.menu_items (vendor_id, name, diets) values ($1, 'x', '{veg}')",
          [otherKitchenId],
        ),
      ).toBe(INSUFFICIENT_PRIVILEGE);
    });
    await as(otherOwnerId, () => addDish(otherKitchenId));
    await as(ownerId, async () => {
      expect(
        await rows("select id from public.menu_items where vendor_id = $1", [otherKitchenId]),
      ).toHaveLength(0);
      const r = await db.query("update public.menu_items set name = 'taken' where vendor_id = $1", [
        otherKitchenId,
      ]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("are readable by admins but hidden from customers and anon", async () => {
    await addDish(kitchenId);
    expect(
      await as(adminId, () => rows("select id from public.menu_items where vendor_id = $1", [kitchenId])),
    ).toHaveLength(1);
    expect(await as(customerId, () => rows("select id from public.menu_items"))).toHaveLength(0);
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.menu_items")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("only use known diets and allergens, at least one diet, and never list an allergen twice", async () => {
    for (const sql of [
      "insert into public.menu_items (vendor_id, name, diets) values ($1, 'x', '{}')",
      "insert into public.menu_items (vendor_id, name, diets) values ($1, 'x', '{vegan_ish}')",
      "insert into public.menu_items (vendor_id, name, diets, allergens_contains) values ($1, 'x', '{veg}', '{gluten}')",
      "insert into public.menu_items (vendor_id, name, diets, allergens_contains, allergens_may_contain) values ($1, 'x', '{veg}', '{milk}', '{milk}')",
      "insert into public.menu_items (vendor_id, name, diets) values ($1, '', '{veg}')",
    ]) {
      expect(await errorCode(db, sql, [kitchenId])).toBe(CHECK);
    }
  });
});

describe("weekly menu", () => {
  it("lists the kitchen's own dishes on dates, never another kitchen's", async () => {
    const mine = (await addDish(kitchenId)).rows[0].id;
    const theirs = (await addDish(otherKitchenId)).rows[0].id;
    await as(ownerId, async () => {
      await db.query(
        "insert into public.vendor_menu_days (vendor_id, served_on, menu_item_id) values ($1, '2027-01-11', $2)",
        [kitchenId, mine],
      );
      expect(await rows("select served_on::text as day from public.vendor_menu_days")).toEqual([
        { day: "2027-01-11" },
      ]);
    });
    expect(
      await errorCode(
        db,
        "insert into public.vendor_menu_days (vendor_id, served_on, menu_item_id) values ($1, '2027-01-11', $2)",
        [kitchenId, theirs],
      ),
    ).toBe(FOREIGN_KEY);
  });
});

describe("plans", () => {
  const addPlan = (vendorId: string, price = 9900) =>
    db.query(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Weekday lunch', 'Dal, sabzi, 4 rotis, rice', 5, $2) returning id`,
      [vendorId, price],
    );

  it("owners create, change, pause and hide their own plans", async () => {
    await as(ownerId, async () => {
      const id = (await addPlan(kitchenId)).rows[0].id;
      await db.query("update public.plans set price_cents = 10500, active = false where id = $1", [id]);
      await db.query("update public.plans set deleted_at = now() where id = $1", [id]);
      expect(await rows("select price_cents, active from public.plans where id = $1", [id])).toEqual([
        { price_cents: 10500, active: false },
      ]);
      expect(
        await errorCode(db, "update public.plans set vendor_id = $1 where id = $2", [otherKitchenId, id]),
      ).toBe(INSUFFICIENT_PRIVILEGE);
    });
  });

  it("refuse other kitchens and impossible prices or meal counts", async () => {
    await as(ownerId, async () => {
      expect(
        await errorCode(
          db,
          "insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents) values ($1, 'trial', 'x', 'y', 1, 900)",
          [otherKitchenId],
        ),
      ).toBe(INSUFFICIENT_PRIVILEGE);
    });
    expect(
      await errorCode(
        db,
        "insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents) values ($1, 'trial', 'x', 'y', 0, 900)",
        [kitchenId],
      ),
    ).toBe(CHECK);
    expect(
      await errorCode(
        db,
        "insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents) values ($1, 'trial', 'x', 'y', 1, 50)",
        [kitchenId],
      ),
    ).toBe(CHECK);
    expect(
      await errorCode(
        db,
        "insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents, currency) values ($1, 'trial', 'x', 'y', 1, 900, 'USD')",
        [kitchenId],
      ),
    ).toBe(CHECK);
  });
});

describe("delivery settings", () => {
  it("owners set their cities, days, windows, closed dates, fee, minimum and capacity", async () => {
    await as(ownerId, async () => {
      await db.query(
        "insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey'), ($1, 'delta')",
        [kitchenId],
      );
      await db.query("insert into public.vendor_delivery_days values ($1, 1, '11:30', '13:30')", [kitchenId]);
      await db.query("update public.vendor_delivery_days set window_end = '14:00' where vendor_id = $1", [
        kitchenId,
      ]);
      await db.query(
        "insert into public.vendor_closed_dates (vendor_id, closed_on, reason) values ($1, '2027-10-20', 'Diwali')",
        [kitchenId],
      );
      await db.query(
        "update public.vendors set delivery_fee_cents = 300, min_order_cents = 2000, daily_capacity = 40 where id = $1",
        [kitchenId],
      );
      await db.query("delete from public.vendor_zones where vendor_id = $1 and city = 'delta'", [kitchenId]);
      expect(await rows("select city from public.vendor_zones")).toEqual([{ city: "surrey" }]);
      expect(
        await rows(
          "select delivery_fee_cents, min_order_cents, daily_capacity from public.vendors where id = $1",
          [kitchenId],
        ),
      ).toEqual([{ delivery_fee_cents: 300, min_order_cents: 2000, daily_capacity: 40 }]);
    });
  });

  it("cannot be set for another kitchen", async () => {
    await as(ownerId, async () => {
      for (const sql of [
        "insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')",
        "insert into public.vendor_delivery_days values ($1, 1, '11:30', '13:30')",
        "insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, '2027-10-20')",
      ]) {
        expect(await errorCode(db, sql, [otherKitchenId])).toBe(INSUFFICIENT_PRIVILEGE);
      }
      const r = await db.query("update public.vendors set delivery_fee_cents = 0 where id = $1", [
        otherKitchenId,
      ]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("refuse cities we do not serve, short or backwards windows and impossible amounts", async () => {
    // A city off the list (public.service_cities) breaks the foreign key.
    expect(
      await errorCode(db, "insert into public.vendor_zones (vendor_id, city) values ($1, 'toronto')", [
        kitchenId,
      ]),
    ).toBe("23503");
    for (const [sql, params] of [
      ["insert into public.vendor_delivery_days values ($1, 8, '11:30', '13:30')", [kitchenId]],
      ["insert into public.vendor_delivery_days values ($1, 1, '13:30', '11:30')", [kitchenId]],
      ["insert into public.vendor_delivery_days values ($1, 1, '11:30', '11:45')", [kitchenId]],
      ["update public.vendors set delivery_fee_cents = -1 where id = $1", [kitchenId]],
      ["update public.vendors set daily_capacity = 0 where id = $1", [kitchenId]],
    ] as const) {
      expect(await errorCode(db, sql, [...params])).toBe(CHECK);
    }
  });

  it("are readable by admins, hidden from customers", async () => {
    await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
    expect(
      await as(adminId, () => rows("select city from public.vendor_zones where vendor_id = $1", [kitchenId])),
    ).toHaveLength(1);
    expect(await as(customerId, () => rows("select city from public.vendor_zones"))).toHaveLength(0);
  });
});
