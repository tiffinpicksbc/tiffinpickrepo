import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// The shared orders foundation: who can read orders, deliveries and the ledger. Nobody signed in can write.

let db: pg.Client;
let adminId: string;
let customerId: string;
let otherCustomerId: string;
let ownerId: string;
let otherOwnerId: string;
let kitchenId: string;
let paidId: string;
let pendingId: string;

const CHECK = "23514";

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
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

const insertOrder = (status: string, paid: boolean, extra = "") =>
  db.query(
    `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
       commission_bps, commission_cents, paid_at ${extra ? ", " + extra.split("=")[0] : ""})
     values ($1, $2, (select id from test_plan), $3, 5, 'Test Customer', '+16045550111', 'surrey', '1 Test St, Surrey',
       current_date + 1, 6000, 1000, 7000, 1500, 900, ${paid ? "now()" : "null"} ${extra ? ", " + extra.split("=")[1] : ""})
     returning id`,
    [customerId, kitchenId, status],
  );

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  otherCustomerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  otherOwnerId = await createUser(db, "vendor");
  const insert = `insert into public.vendors (owner_id, business_name, base_city, phone)
                  values ($1, $2, 'surrey', '+16045550144') returning id`;
  kitchenId = (await db.query(insert, [ownerId, "Orders Kitchen"])).rows[0].id;
  await db.query(insert, [otherOwnerId, "Other Orders Kitchen"]);
  paidId = (await insertOrder("awaiting_kitchen", true)).rows[0].id;
  pendingId = (await insertOrder("pending_payment", false)).rows[0].id;
  await db.query(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
     values ($1, $2, current_date + 1, '11:30', '13:30'), ($3, $2, current_date + 1, '11:30', '13:30')`,
    [paidId, kitchenId, pendingId],
  );
  await db.query(
    "insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id) values ($1, $2, 'charge', 7000, 'ch_x')",
    [kitchenId, paidId],
  );
});

describe("orders and deliveries", () => {
  it("customers read only their own", async () => {
    expect(await as(customerId, () => rows("select id from public.orders"))).toHaveLength(2);
    expect(await as(customerId, () => rows("select id from public.deliveries"))).toHaveLength(2);
    expect(await as(otherCustomerId, () => rows("select id from public.orders"))).toHaveLength(0);
    expect(await as(otherCustomerId, () => rows("select id from public.deliveries"))).toHaveLength(0);
  });

  it("kitchens read their paid orders and their deliveries, not unpaid checkouts or other kitchens'", async () => {
    expect(await as(ownerId, () => rows("select id from public.orders"))).toEqual([{ id: paidId }]);
    expect(await as(ownerId, () => rows("select id from public.deliveries"))).toHaveLength(2);
    expect(await as(otherOwnerId, () => rows("select id from public.orders"))).toHaveLength(0);
    expect(await as(otherOwnerId, () => rows("select id from public.deliveries"))).toHaveLength(0);
  });

  it("admins read everything; anon nothing", async () => {
    expect(
      await as(adminId, () => rows("select id from public.orders where vendor_id = $1", [kitchenId])),
    ).toHaveLength(2);
    expect(
      await as(adminId, () => rows("select id from public.ledger_entries where vendor_id = $1", [kitchenId])),
    ).toHaveLength(1);
    await actAs(db, "anon");
    for (const table of ["orders", "deliveries", "ledger_entries"]) {
      expect(await errorCode(db, `select 1 from public.${table}`)).toBe(INSUFFICIENT_PRIVILEGE);
    }
  });

  it("nobody signed in can change them directly", async () => {
    for (const user of [customerId, ownerId, adminId]) {
      await as(user, async () => {
        expect(
          await errorCode(db, "update public.orders set status = 'cancelled' where id = $1", [paidId]),
        ).toBe(INSUFFICIENT_PRIVILEGE);
        expect(await errorCode(db, "update public.deliveries set status = 'delivered'")).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
        expect(await errorCode(db, "delete from public.orders where id = $1", [paidId])).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
        expect(
          await errorCode(
            db,
            "insert into public.ledger_entries (vendor_id, kind, amount_cents) values ($1, 'adjustment', -100)",
            [kitchenId],
          ),
        ).toBe(INSUFFICIENT_PRIVILEGE);
      });
    }
  });
});

describe("ledger", () => {
  it("kitchens read only their own entries; each Stripe object is recorded once", async () => {
    expect(await as(ownerId, () => rows("select kind from public.ledger_entries"))).toEqual([
      { kind: "charge" },
    ]);
    expect(await as(otherOwnerId, () => rows("select kind from public.ledger_entries"))).toHaveLength(0);
    expect(await as(customerId, () => rows("select kind from public.ledger_entries"))).toHaveLength(0);
    expect(
      await errorCode(
        db,
        "insert into public.ledger_entries (vendor_id, kind, amount_cents, stripe_object_id) values ($1, 'charge', 7000, 'ch_x')",
        [kitchenId],
      ),
    ).toBe("23505");
  });
});

describe("money rules", () => {
  it("the total adds up, commission is at most the food, and no tax is charged yet", async () => {
    for (const bad of [
      "update public.orders set total_cents = 6999 where id = $1",
      "update public.orders set commission_cents = 6001 where id = $1",
      "update public.orders set tax_cents = 350, total_cents = 7350 where id = $1",
      "update public.orders set refunded_cents = 7001 where id = $1",
      "update public.orders set delivery_phone = '555' where id = $1",
    ]) {
      expect(await errorCode(db, bad, [paidId])).toBe(CHECK);
    }
  });

  it("orders get a short readable code", async () => {
    const [{ code }] = await rows("select code from public.orders where id = $1", [paidId]);
    expect(code).toMatch(/^TP-[0-9A-F]{6}$/);
  });
});

describe("My orders", () => {
  it("customers see their paid orders with the kitchen's name, never unpaid checkouts or others' orders", async () => {
    const mine = await as(customerId, () =>
      rows("select id, kitchen_name, meals_left from public.my_orders()"),
    );
    expect(mine).toEqual([{ id: paidId, kitchen_name: "Orders Kitchen", meals_left: "1" }]);
    const detail = await as(customerId, () => rows("select public.my_order($1) as o", [paidId]));
    expect(detail[0].o).toMatchObject({
      kitchen_phone: "+16045550144",
      deliveries: [{ status: "scheduled" }],
    });
    expect(
      (await as(customerId, () => rows("select public.my_order($1) as o", [pendingId])))[0].o,
    ).toBeNull();
    expect(await as(otherCustomerId, () => rows("select id from public.my_orders()"))).toHaveLength(0);
    expect(
      (await as(otherCustomerId, () => rows("select public.my_order($1) as o", [paidId])))[0].o,
    ).toBeNull();
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.my_orders()")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
