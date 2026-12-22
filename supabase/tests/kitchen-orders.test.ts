import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Milestone 5: kitchens accept or decline paid orders and dispatch meals, only through owner-only functions.

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;
let otherOwnerId: string;
let kitchenId: string;
let otherKitchenId: string;
let waitingId: string;
let paidByStripeId: string;
let activeId: string;
let todayId: string;
let tomorrowId: string;

const RAISED = "P0001";
const today = "(now() at time zone 'America/Vancouver')::date";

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
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0];
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
/** Runs a statement as a user and returns the error code, or null. */
const tryAs = (userId: string, sql: string, params: unknown[] = []) =>
  as(userId, () => errorCode(db, sql, params));

async function insertOrder(status: string, paymentIntent: string | null = null) {
  const { id } = await one(
    `with test_plan as (insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($2, 'weekly', 'Test plan', 'Test meal', 5, 5000) returning id)
     insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
       commission_bps, commission_cents, paid_at, stripe_payment_intent_id)
     values ($1, $2, (select id from test_plan), $3::public.order_status, 2, 'Test Customer', '+16045550111', 'surrey', '1 Test St, Surrey',
       ${today}, 6000, 1000, 7000, 1500, 900, case when $3::public.order_status = 'pending_payment' then null else now() end, $4)
     returning id`,
    [customerId, kitchenId, status, paymentIntent],
  );
  return id as string;
}
const addDelivery = async (orderId: string, dayOffset: number) =>
  (
    await one(
      `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
       values ($1, $2, ${today} + $3::int, '11:30', '13:30') returning id`,
      [orderId, kitchenId, dayOffset],
    )
  ).id as string;
const status = async (table: "orders" | "deliveries", id: string) =>
  (await one(`select status from public.${table} where id = $1`, [id])).status;
const audit = (action: string, targetId: string) =>
  rows("select actor_id, metadata from public.audit_log where action = $1 and target_id = $2", [
    action,
    targetId,
  ]);

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  otherOwnerId = await createUser(db, "vendor");
  const insert = `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
                    permit_expires_on)
                  values ($1, $2, 'surrey', '+16045550144', 'approved', now(), current_date + 30) returning id`;
  kitchenId = (await one(insert, [ownerId, "Dispatch Kitchen"])).id;
  otherKitchenId = (await one(insert, [otherOwnerId, "Other Dispatch Kitchen"])).id;
  waitingId = await insertOrder("awaiting_kitchen");
  await addDelivery(waitingId, 1);
  await addDelivery(waitingId, 2);
  paidByStripeId = await insertOrder("awaiting_kitchen", "pi_test123");
  activeId = await insertOrder("active");
  todayId = await addDelivery(activeId, 0);
  tomorrowId = await addDelivery(activeId, 1);
});

describe("accept_order", () => {
  it("the owner accepts a waiting order, once, and it is audited", async () => {
    expect(await tryAs(ownerId, "select public.accept_order($1)", [waitingId])).toBeNull();
    expect(
      await one("select status, accepted_at from public.orders where id = $1", [waitingId]),
    ).toMatchObject({
      status: "active",
      accepted_at: expect.any(Date),
    });
    expect(await audit("accept_order", waitingId)).toEqual([
      { actor_id: ownerId, metadata: expect.objectContaining({ code: expect.stringMatching(/^TP-/) }) },
    ]);
    expect(await tryAs(ownerId, "select public.accept_order($1)", [waitingId])).toBe(RAISED);
  });

  it("other kitchens, customers and admins cannot accept; unpaid checkouts are invisible", async () => {
    for (const user of [otherOwnerId, customerId, adminId]) {
      expect(await tryAs(user, "select public.accept_order($1)", [waitingId])).toBe(INSUFFICIENT_PRIVILEGE);
    }
    const unpaid = await insertOrder("pending_payment");
    expect(await tryAs(ownerId, "select public.accept_order($1)", [unpaid])).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await status("orders", waitingId)).toBe("awaiting_kitchen");
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.accept_order($1)", [waitingId])).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("a kitchen that is no longer approved cannot accept new orders", async () => {
    await db.query("update public.vendors set status = 'suspended' where id = $1", [kitchenId]);
    expect(await tryAs(ownerId, "select public.accept_order($1)", [waitingId])).toBe(RAISED);
  });
});

describe("decline_order", () => {
  it("needs a reason, cancels every scheduled meal and needs no refund without a Stripe payment", async () => {
    expect(await tryAs(ownerId, "select public.decline_order($1, '  ')", [waitingId])).toBe(RAISED);
    expect(
      await tryAs(ownerId, "select public.decline_order($1, 'Fully booked that week')", [waitingId]),
    ).toBeNull();
    expect(
      await one(
        "select status, decline_reason, decline_refund_status, declined_at from public.orders where id = $1",
        [waitingId],
      ),
    ).toMatchObject({
      status: "declined",
      decline_reason: "Fully booked that week",
      decline_refund_status: "not_needed",
      declined_at: expect.any(Date),
    });
    expect(await rows("select status from public.deliveries where order_id = $1", [waitingId])).toEqual([
      { status: "cancelled" },
      { status: "cancelled" },
    ]);
    expect(await audit("decline_order", waitingId)).toHaveLength(1);
  });

  it("declining twice changes nothing; an accepted order cannot be declined", async () => {
    await as(ownerId, () => db.query("select public.decline_order($1, 'Fully booked')", [paidByStripeId]));
    expect(await tryAs(ownerId, "select public.decline_order($1, 'Again')", [paidByStripeId])).toBeNull();
    expect(await audit("decline_order", paidByStripeId)).toHaveLength(1);
    expect(await tryAs(ownerId, "select public.decline_order($1, 'Too late')", [activeId])).toBe(RAISED);
  });

  it("other kitchens, customers and admins cannot decline", async () => {
    for (const user of [otherOwnerId, customerId, adminId]) {
      expect(await tryAs(user, "select public.decline_order($1, 'No thanks')", [waitingId])).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
  });

  it("a Stripe payment leaves the refund pending until the server records Stripe's refund, once", async () => {
    await as(ownerId, () => db.query("select public.decline_order($1, 'Fully booked')", [paidByStripeId]));
    expect(
      await one("select decline_refund_status from public.orders where id = $1", [paidByStripeId]),
    ).toEqual({
      decline_refund_status: "pending",
    });
    // Only the server records it.
    for (const user of [ownerId, customerId, adminId]) {
      expect(await tryAs(user, "select public.record_decline_refund($1, 're_1')", [paidByStripeId])).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
    expect(
      await errorCode(db, "select public.record_decline_refund($1, 'not-a-refund')", [paidByStripeId]),
    ).toBe(RAISED);
    await db.query("select public.record_decline_refund($1, 're_First1')", [paidByStripeId]);
    await db.query("select public.record_decline_refund($1, 're_Second2')", [paidByStripeId]);
    expect(
      await one("select decline_refund_status, decline_refund_id from public.orders where id = $1", [
        paidByStripeId,
      ]),
    ).toEqual({ decline_refund_status: "requested", decline_refund_id: "re_First1" });
    expect(await audit("decline_refund_requested", paidByStripeId)).toHaveLength(1);
  });
});

describe("dispatch", () => {
  it("out for delivery records who is delivering and the arrival window in Vancouver time", async () => {
    expect(
      await tryAs(ownerId, "select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')", [todayId]),
    ).toBeNull();
    const row = await one(
      `select status, courier_name, dispatched_at,
              to_char(eta_from at time zone 'America/Vancouver', 'HH24:MI') as eta_from,
              to_char(eta_to at time zone 'America/Vancouver', 'HH24:MI') as eta_to
       from public.deliveries where id = $1`,
      [todayId],
    );
    expect(row).toMatchObject({
      status: "out_for_delivery",
      courier_name: "Raj",
      dispatched_at: expect.any(Date),
      eta_from: "12:00",
      eta_to: "12:30",
    });
    expect(await audit("dispatch_delivery", todayId)).toHaveLength(1);
    // Not twice.
    expect(
      await tryAs(ownerId, "select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')", [todayId]),
    ).toBe(RAISED);
  });

  it("needs a name and a window that ends after it starts; never for a later day or an order not accepted", async () => {
    for (const bad of [
      "select public.dispatch_delivery($1, ' ', '12:00', '12:30')",
      "select public.dispatch_delivery($1, 'Raj', '12:30', '12:00')",
      "select public.dispatch_delivery($1, 'Raj', null, '12:00')",
    ]) {
      expect(await tryAs(ownerId, bad, [todayId])).toBe(RAISED);
    }
    expect(
      await tryAs(ownerId, "select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')", [tomorrowId]),
    ).toBe(RAISED);
    const waitingToday = await addDelivery(waitingId, 0);
    expect(
      await tryAs(ownerId, "select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')", [waitingToday]),
    ).toBe(RAISED);
  });

  it("other kitchens, customers and admins cannot dispatch, deliver or fail a meal", async () => {
    for (const user of [otherOwnerId, customerId, adminId]) {
      for (const sql of [
        "select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')",
        "select public.mark_delivered($1, null)",
        "select public.mark_delivery_failed($1, 'Nobody home')",
      ]) {
        expect(await tryAs(user, sql, [todayId])).toBe(INSUFFICIENT_PRIVILEGE);
      }
    }
    for (const sql of [
      "select public.dispatchable_delivery($1)",
      "select public.complete_order_if_done($1)",
    ]) {
      expect(await tryAs(ownerId, sql, [todayId])).toBe(INSUFFICIENT_PRIVILEGE);
    }
    expect(await status("deliveries", todayId)).toBe("scheduled");
  });

  it("delivered (with or without dispatch first) closes the meal; the last meal completes the order", async () => {
    await as(ownerId, () =>
      db.query("select public.dispatch_delivery($1, 'Raj', '12:00', '12:30')", [todayId]),
    );
    expect(await tryAs(ownerId, "select public.mark_delivered($1, null)", [todayId])).toBeNull();
    expect(
      await one("select status, delivered_at from public.deliveries where id = $1", [todayId]),
    ).toMatchObject({
      status: "delivered",
      delivered_at: expect.any(Date),
    });
    expect(await status("orders", activeId)).toBe("active");
    expect(await tryAs(ownerId, "select public.mark_delivered($1, null)", [todayId])).toBe(RAISED);
    expect(await tryAs(ownerId, "select public.mark_delivery_failed($1, 'Oops')", [todayId])).toBe(RAISED);

    // The other meal fails (made due today for the test): nothing is left, so the order is completed.
    await db.query(`update public.deliveries set deliver_on = ${today} - 1 where id = $1`, [tomorrowId]);
    expect(await tryAs(ownerId, "select public.mark_delivery_failed($1, ' ')", [tomorrowId])).toBe(RAISED);
    expect(
      await tryAs(ownerId, "select public.mark_delivery_failed($1, 'Nobody home, phone off')", [tomorrowId]),
    ).toBeNull();
    expect(
      await one("select status, failure_reason from public.deliveries where id = $1", [tomorrowId]),
    ).toEqual({
      status: "failed",
      failure_reason: "Nobody home, phone off",
    });
    expect(await status("orders", activeId)).toBe("completed");
    expect(await audit("mark_delivered", todayId)).toHaveLength(1);
    expect(await audit("mark_delivery_failed", tomorrowId)).toHaveLength(1);
  });

  it("an order that still owes a meal (a skip that could not be rescheduled) stays active", async () => {
    await db.query("update public.orders set meals = 3 where id = $1", [activeId]);
    await db.query(`update public.deliveries set deliver_on = ${today} - 1 where id = $1`, [tomorrowId]);
    await as(ownerId, async () => {
      await db.query("select public.mark_delivered($1, null)", [todayId]);
      await db.query("select public.mark_delivery_failed($1, 'Nobody home')", [tomorrowId]);
    });
    expect(await status("orders", activeId)).toBe("active");
  });

  it("a drop-off photo must already be in the kitchen's own folder of delivery-photos", async () => {
    const own = `${kitchenId}/${todayId}.jpg`;
    const others = `${otherKitchenId}/${todayId}.jpg`;
    await db.query(
      `insert into storage.objects (bucket_id, name) values ('delivery-photos', $1), ('delivery-photos', $2),
         ('vendor-documents', $3)`,
      [own, others, `${kitchenId}/permit.jpg`],
    );
    for (const path of ["missing.jpg", others, `${kitchenId}/permit.jpg`]) {
      expect(await tryAs(ownerId, "select public.mark_delivered($1, $2)", [todayId, path])).toBe(RAISED);
    }
    expect(await tryAs(ownerId, "select public.mark_delivered($1, $2)", [todayId, own])).toBeNull();
    expect(await one("select delivered_photo_path from public.deliveries where id = $1", [todayId])).toEqual({
      delivered_photo_path: own,
    });
  });
});

describe("delivery-photos storage", () => {
  const objects = (userId: string) =>
    as(userId, () =>
      rows("select name from storage.objects where bucket_id = 'delivery-photos' order by name"),
    );

  it("owners upload only into their own folder; the customer, owner and admins read an attached photo", async () => {
    const own = `${kitchenId}/a.jpg`;
    expect(
      await tryAs(ownerId, "insert into storage.objects (bucket_id, name) values ('delivery-photos', $1)", [
        own,
      ]),
    ).toBeNull();
    expect(
      await tryAs(ownerId, "insert into storage.objects (bucket_id, name) values ('delivery-photos', $1)", [
        `${otherKitchenId}/b.jpg`,
      ]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await tryAs(
        customerId,
        "insert into storage.objects (bucket_id, name) values ('delivery-photos', $1)",
        [`${kitchenId}/c.jpg`],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);

    // Before the photo is attached, the customer cannot see it.
    expect(await objects(customerId)).toEqual([]);
    await as(ownerId, () => db.query("select public.mark_delivered($1, $2)", [todayId, own]));
    expect(await objects(ownerId)).toEqual([{ name: own }]);
    expect(await objects(customerId)).toEqual([{ name: own }]);
    expect(await objects(adminId)).toEqual([{ name: own }]);
    expect(await objects(otherOwnerId)).toEqual([]);
    const stranger = await createUser(db);
    expect(await objects(stranger)).toEqual([]);
  });

  it("owners delete only photos not attached to a delivery", async () => {
    const attached = `${kitchenId}/attached.jpg`;
    const loose = `${kitchenId}/loose.jpg`;
    await db.query(
      "insert into storage.objects (bucket_id, name) values ('delivery-photos', $1), ('delivery-photos', $2)",
      [attached, loose],
    );
    await as(ownerId, () => db.query("select public.mark_delivered($1, $2)", [todayId, attached]));
    // The Storage API sets this before deleting; plain SQL deletes are refused otherwise.
    await db.query("select set_config('storage.allow_delete_query', 'true', true)");
    const remove = (userId: string, name: string) =>
      as(
        userId,
        async () => (await db.query("delete from storage.objects where name = $1", [name])).rowCount,
      );
    expect(await remove(otherOwnerId, loose)).toBe(0);
    expect(await remove(ownerId, attached)).toBe(0);
    expect(await remove(ownerId, loose)).toBe(1);
  });
});
