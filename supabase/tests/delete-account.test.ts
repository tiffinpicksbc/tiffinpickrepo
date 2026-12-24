import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Customers delete their own account (founder, 2026-12-24).

let db: pg.Client;
let customerId: string;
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
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await db.query(
      `insert into public.vendors (owner_id, business_name, base_city, phone)
       values ($1, 'Delete Test Kitchen', 'surrey', '+16045550177') returning id`,
      [ownerId],
    )
  ).rows[0].id;
  await db.query(
    "insert into public.waitlist_students (email, city) select email, 'surrey' from auth.users where id = $1",
    [customerId],
  );
});
afterEach(async () => {
  await db.query("rollback");
});

const addOrder = async (status: string) =>
  (
    await db.query(
      `with p as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
         values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
       insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name, delivery_phone,
         delivery_city, delivery_address, delivery_notes, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
         commission_bps, commission_cents, paid_at, is_gift, gift_from, gift_email, gift_message)
       values ($1, $2, (select id from p), $3, 2, 'Priya Sharma', '+16045550111', 'surrey', '1 Test St', 'Ring twice',
         current_date, 4000, 0, 4000, 1500, 600, now(), true, 'Priya', 'friend@test.invalid', 'Enjoy') returning id`,
      [customerId, kitchenId, status],
    )
  ).rows[0].id as string;

const deleteMine = async (userId = customerId) => {
  await actAs(db, { userId });
  const r = await db.query("select public.delete_my_account() as photos");
  await db.query("reset role");
  return r.rows[0].photos as string[];
};

describe("delete_my_account", () => {
  it("wipes the customer's details and keeps past orders without them", async () => {
    const orderId = await addOrder("completed");
    expect(await deleteMine()).toEqual([]);
    const order = (await db.query("select * from public.orders where id = $1", [orderId])).rows[0];
    expect(order).toMatchObject({
      customer_name: "Deleted customer",
      delivery_phone: null,
      delivery_address: "Removed at the customer's request",
      delivery_notes: null,
      gift_from: "Deleted customer",
      gift_email: null,
      gift_message: null,
      total_cents: 4000,
    });
    const email = (await db.query("select email from auth.users where id = $1", [customerId])).rows[0].email;
    expect(
      (await db.query("select 1 from public.waitlist_students where email = $1", [email])).rowCount,
    ).toBe(0);
    const log = await db.query(
      "select actor_id, metadata from public.audit_log where action = 'delete_my_account' and target_id = $1",
      [customerId],
    );
    expect(log.rows).toEqual([{ actor_id: null, metadata: {} }]);

    // Then the server deletes the login: the order stays, unlinked.
    await db.query("delete from auth.users where id = $1", [customerId]);
    expect(
      (await db.query("select customer_id from public.orders where id = $1", [orderId])).rows[0],
    ).toEqual({
      customer_id: null,
    });
  });

  it("is refused while a plan is still running", async () => {
    for (const status of ["awaiting_kitchen", "active", "paused"]) {
      await db.query("savepoint s");
      await addOrder(status);
      await actAs(db, { userId: customerId });
      expect(await errorCode(db, "select public.delete_my_account()")).toBe("P0001");
      await db.query("rollback to savepoint s");
    }
  });

  it("is refused to kitchen owners and anon", async () => {
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.delete_my_account()")).toBe("P0001");
    await db.query("reset role");
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.delete_my_account()")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("returns problem photos to delete and clears them", async () => {
    const orderId = await addOrder("completed");
    const deliveryId = (
      await db.query(
        `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
         values ($1, $2, current_date - 1, '11:30', '13:30', 'delivered') returning id`,
        [orderId, kitchenId],
      )
    ).rows[0].id;
    const photo = `${customerId}/photo.jpg`;
    await db.query(
      `insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description, photo_path)
       values ($1, $2, $3, $4, 'quality', 'The food arrived cold', $5)`,
      [orderId, deliveryId, customerId, kitchenId, photo],
    );
    expect(await deleteMine()).toEqual([photo]);
    expect(
      (await db.query("select photo_path from public.issues where order_id = $1", [orderId])).rows,
    ).toEqual([{ photo_path: null }]);
  });
});
