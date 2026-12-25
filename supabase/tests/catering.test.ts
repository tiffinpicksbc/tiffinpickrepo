import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Catering (milestone 7): a customer asks, matching kitchens quote without seeing who asked, the customer accepts
// one quote and pays in full through the usual checkout, and the booking follows the order.

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;
let kitchenId: string;
let otherOwnerId: string;
let otherKitchenId: string;

const FAILED = "P0001";
const EVENT = "(now() at time zone 'America/Vancouver')::date + 10";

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

async function listedKitchen(owner: string, name: string, catering = true) {
  const id = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, stripe_account_id, offers_catering)
       values ($1, $2, 'surrey', '+16045550166', 'approved', now(), current_date + 90, true, 'acct_test_' || $2, $3)
       returning id`,
      [owner, name, catering],
    )
  ).id as string;
  await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [id]);
  await db.query(
    "insert into public.vendor_delivery_days select $1, d, '11:30', '13:30' from generate_series(1, 7) d",
    [id],
  );
  await db.query("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [id]);
  await db.query(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'weekly', 'Week', 'Dal, rotis', 5, 6000)`,
    [id],
  );
  return id;
}

const REQUEST = `select public.create_catering_request('surrey', ${EVENT}, '18:00', 40, '{veg,jain}',
  'Birthday dinner, buffet style', 80000) as id`;
const request = (userId = customerId) => as(userId, async () => (await one(REQUEST)).id as string);
const QUOTE = `select public.send_catering_quote($1, $2, 5000, 'Paneer tikka, dal makhani, jeera rice, naan, gulab jamun',
  ${EVENT} - 1) as id`;
const quote = (owner: string, requestId: string, food = 70000) =>
  as(owner, async () => (await one(QUOTE, [requestId, food])).id as string);
const ACCEPT = `select public.accept_catering_quote($1, 'Asha Test', '+16045550123', '12 Test Ave', 'Side door') as id`;
const accept = (quoteId: string) => as(customerId, async () => (await one(ACCEPT, [quoteId])).id as string);
const pay = (orderId: string, amount: number) =>
  db.query("select public.mark_order_paid($1, 'cs_test', $2, $3, $4)", [
    orderId,
    `pi_${orderId}`,
    `ch_${orderId}`,
    amount,
  ]);

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  otherOwnerId = await createUser(db, "vendor");
  await db.query(
    "update public.service_cities set orders_open = true, opened_at = now() where city = 'surrey'",
  );
  kitchenId = await listedKitchen(ownerId, "Catering Kitchen");
  otherKitchenId = await listedKitchen(otherOwnerId, "Other Kitchen");
});

describe("requests", () => {
  it("customers ask for catering in an open city, ahead of time, and read only their own requests", async () => {
    const id = await request();
    expect(await one("select * from public.catering_requests where id = $1", [id])).toMatchObject({
      customer_id: customerId,
      city: "surrey",
      guests: 40,
      diets: ["jain", "veg"],
      budget_cents: 80000,
      status: "open",
    });
    expect(await as(customerId, () => rows("select id from public.catering_requests"))).toEqual([{ id }]);
    expect(await as(adminId, () => rows("select id from public.catering_requests"))).toEqual([{ id }]);
    expect(await as(await createUser(db), () => rows("select id from public.catering_requests"))).toEqual([]);
    // Kitchens never read the table, so they never see who asked.
    expect(await as(ownerId, () => rows("select id from public.catering_requests"))).toEqual([]);
  });

  it("refuses closed cities, events too soon or too far, and odd guest counts", async () => {
    const ask = (city: string, days: number, guests: number) =>
      as(customerId, () =>
        errorCode(
          db,
          `select public.create_catering_request($1, (now() at time zone 'America/Vancouver')::date + $2::int,
             '18:00', $3, '{}', null)`,
          [city, days, guests],
        ),
      );
    expect(await ask("delta", 10, 40)).toBe(FAILED);
    expect(await ask("surrey", 1, 40)).toBe(FAILED);
    expect(await ask("surrey", 200, 40)).toBe(FAILED);
    expect(await ask("surrey", 10, 5)).toBe(FAILED);
    expect(await ask("surrey", 10, 40)).toBeNull();
  });

  it("allows three open requests at a time, and closing one frees a place", async () => {
    const ids = [await request(), await request(), await request()];
    expect(await as(customerId, () => errorCode(db, REQUEST))).toBe(FAILED);
    await as(customerId, () => db.query("select public.close_my_catering_request($1)", [ids[0]]));
    expect(await request()).toBeTruthy();
    const stranger = await createUser(db);
    expect(
      await as(stranger, () => errorCode(db, "select public.close_my_catering_request($1)", [ids[1]])),
    ).toBe(FAILED);
  });

  it("anon can't ask", async () => {
    await actAs(db, "anon");
    expect(await errorCode(db, REQUEST)).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
  });
});

describe("kitchens and quotes", () => {
  it("shows a request to matching kitchens only, without the customer", async () => {
    const id = await request();
    const seen = await as(ownerId, () => rows("select * from public.kitchen_catering_requests()"));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ request_id: id, guests: 40, deliver_at: "18:00", can_quote: true });
    expect(Object.keys(seen[0])).not.toContain("customer_id");

    const noCatering = await listedKitchen(await createUser(db, "vendor"), "No Catering", false);
    const owner3 = (await one("select owner_id from public.vendors where id = $1", [noCatering])).owner_id;
    expect(await as(owner3, () => rows("select * from public.kitchen_catering_requests()"))).toEqual([]);

    // Closed that day: not shown, and a quote is refused.
    await db.query(`insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, ${EVENT})`, [
      otherKitchenId,
    ]);
    expect(await as(otherOwnerId, () => rows("select * from public.kitchen_catering_requests()"))).toEqual(
      [],
    );
    expect(await as(otherOwnerId, () => errorCode(db, QUOTE, [id, 70000]))).toBe(FAILED);
  });

  it("kitchens quote, change and withdraw; customers see live quotes only", async () => {
    const id = await request();
    const q = await quote(ownerId, id);
    const q2 = await quote(ownerId, id, 65000);
    expect(q2).toBe(q);
    expect(
      await one("select food_cents, version, status from public.catering_quotes where id = $1", [q]),
    ).toEqual({
      food_cents: 65000,
      version: 2,
      status: "sent",
    });
    const mine = await as(customerId, () => one("select public.my_catering_request($1) as r", [id]));
    expect(mine.r.quotes).toHaveLength(1);
    expect(mine.r.quotes[0]).toMatchObject({
      kitchen_name: "Catering Kitchen",
      total_cents: 70000,
      gst_cents: 0,
      acceptable: true,
    });

    // A kitchen that charges GST: the quote shows it and its total is what checkout charges.
    await db.query(
      "update public.vendors set gst_number = '123456789RT0001', charges_gst = true where id = (select vendor_id from public.catering_quotes where id = $1)",
      [q],
    );
    const withGst = await as(customerId, () => one("select public.my_catering_request($1) as r", [id]));
    expect(withGst.r.quotes[0]).toMatchObject({ gst_rate_bps: 500, gst_cents: 3500, total_cents: 73500 });
    await db.query(
      "update public.vendors set charges_gst = false where id = (select vendor_id from public.catering_quotes where id = $1)",
      [q],
    );

    await as(ownerId, () => db.query("select public.withdraw_catering_quote($1)", [q]));
    expect(
      (await as(customerId, () => one("select public.my_catering_request($1) as r", [id]))).r.quotes,
    ).toEqual([]);
    expect(await as(otherOwnerId, () => rows("select id from public.catering_quotes"))).toEqual([]);
    expect(
      await as(otherOwnerId, () => errorCode(db, "select public.withdraw_catering_quote($1)", [q])),
    ).toBe(FAILED);
  });

  it("refuses a quote valid past the event, or below the kitchen's minimum", async () => {
    const id = await request();
    expect(
      await as(ownerId, () =>
        errorCode(db, `select public.send_catering_quote($1, 70000, 0, 'A full menu here', ${EVENT} + 1)`, [
          id,
        ]),
      ),
    ).toBe(FAILED);
    await db.query("update public.vendors set min_order_cents = 100000 where id = $1", [kitchenId]);
    expect(await as(ownerId, () => errorCode(db, QUOTE, [id, 70000]))).toBe(FAILED);
  });
});

describe("booking", () => {
  it("accepting prices one event delivery with commission on the food; paying books it", async () => {
    const id = await request();
    const q = await quote(ownerId, id);
    const other = await quote(otherOwnerId, id, 60000);
    const orderId = await accept(q);
    expect(await one("select * from public.orders where id = $1", [orderId])).toMatchObject({
      status: "pending_payment",
      plan_id: null,
      catering_quote_id: q,
      plan_name: "Catering for 40 guests",
      meals: 1,
      subtotal_cents: 70000,
      delivery_fee_cents: 5000,
      total_cents: 75000,
      commission_cents: 10500,
      delivery_city: "surrey",
    });
    expect(
      await rows(
        `select deliver_on = ${EVENT} as on_event, to_char(window_start, 'HH24:MI') s, to_char(window_end, 'HH24:MI') e
         from public.deliveries where order_id = $1`,
        [orderId],
      ),
    ).toEqual([{ on_event: true, s: "17:00", e: "18:00" }]);

    await pay(orderId, 75000);
    expect(
      await one("select status, booked_order_id from public.catering_requests where id = $1", [id]),
    ).toEqual({
      status: "booked",
      booked_order_id: orderId,
    });
    expect(await one("select status from public.catering_quotes where id = $1", [q])).toEqual({
      status: "accepted",
    });
    expect(await one("select status from public.catering_quotes where id = $1", [other])).toEqual({
      status: "declined",
    });
    // The kitchen now sees the paid order and its delivery details; it still confirms it.
    expect(await as(ownerId, () => one("select status from public.orders where id = $1", [orderId]))).toEqual(
      {
        status: "awaiting_kitchen",
      },
    );
    expect(await as(customerId, () => errorCode(db, ACCEPT, [other]))).toBe(FAILED);
  });

  it("a second acceptance cancels the first unpaid checkout", async () => {
    const id = await request();
    const first = await accept(await quote(ownerId, id));
    const second = await accept(await quote(otherOwnerId, id));
    expect(await one("select status from public.orders where id = $1", [first])).toEqual({
      status: "cancelled",
    });
    expect(await one("select status from public.orders where id = $1", [second])).toEqual({
      status: "pending_payment",
    });
  });

  it("a kitchen declining reopens the request and brings the other quotes back", async () => {
    const id = await request();
    const q = await quote(ownerId, id);
    const other = await quote(otherOwnerId, id, 60000);
    const orderId = await accept(q);
    await pay(orderId, 75000);
    await as(ownerId, () =>
      db.query("select public.decline_order($1, 'Fully booked that evening')", [orderId]),
    );
    expect(
      await one("select status, booked_order_id from public.catering_requests where id = $1", [id]),
    ).toEqual({
      status: "open",
      booked_order_id: null,
    });
    expect(await one("select status from public.catering_quotes where id = $1", [other])).toEqual({
      status: "sent",
    });
    expect(await one("select status from public.catering_quotes where id = $1", [q])).toEqual({
      status: "declined",
    });
    // The kitchen that declined can't quote again; the others can still be accepted.
    expect(await as(ownerId, () => errorCode(db, QUOTE, [id, 50000]))).toBe(FAILED);
    expect(
      (await as(ownerId, () => rows("select can_quote from public.kitchen_catering_requests()")))[0],
    ).toEqual({ can_quote: false });
    expect(await accept(other)).toBeTruthy();
  });

  it("a booking is one event: it can't be skipped, paused or moved, and its day can't be closed", async () => {
    const id = await request();
    const orderId = await accept(await quote(ownerId, id));
    await pay(orderId, 75000);
    await as(ownerId, () => db.query("select public.accept_order($1)", [orderId]));
    const { id: deliveryId } = await one("select id from public.deliveries where order_id = $1", [orderId]);
    expect(await as(customerId, () => errorCode(db, "select public.skip_my_meal($1)", [deliveryId]))).toBe(
      FAILED,
    );
    expect(await as(customerId, () => errorCode(db, "select public.pause_my_order($1)", [orderId]))).toBe(
      FAILED,
    );
    expect(
      await as(ownerId, () =>
        errorCode(db, `insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, ${EVENT})`, [
          kitchenId,
        ]),
      ),
    ).toBe(FAILED);
    const mine = await as(customerId, () => one("select public.my_order($1) as o", [orderId]));
    expect(mine.o.catering_request_id).toBe(id);
    expect(mine.o.deliveries[0].changeable).toBe(false);
  });

  it("cancelling is free until the kitchen's window, copied when it quoted; then it's closed", async () => {
    // Default window: 24 hours. The event is 10 days out, so the customer can cancel for a full refund.
    const id = await request();
    const q = await quote(ownerId, id);
    expect(await one("select cancel_hours from public.catering_quotes where id = $1", [q])).toEqual({
      cancel_hours: 24,
    });
    const orderId = await accept(q);
    await pay(orderId, 75000);
    const mine = await as(customerId, () => one("select public.my_order($1) as o", [orderId]));
    expect(mine.o).toMatchObject({ cancel_cutoff_hours: 24, refund_if_cancelled: 75000 });
    const cancelled = await as(customerId, () => one("select * from public.cancel_my_order($1)", [orderId]));
    expect(cancelled.refund_cents).toBe(75000);
    expect(await one("select status from public.catering_requests where id = $1", [id])).toEqual({
      status: "closed",
    });
  });

  it("a kitchen's longer window closes cancelling earlier, and changing it later leaves bookings alone", async () => {
    await as(ownerId, () =>
      db.query("update public.vendors set catering_cancel_hours = 336 where id = $1", [kitchenId]),
    );
    const id = await request();
    const q = await quote(ownerId, id);
    // The kitchen shortens its window after quoting: the quote keeps 14 days.
    await as(ownerId, () =>
      db.query("update public.vendors set catering_cancel_hours = 12 where id = $1", [kitchenId]),
    );
    const orderId = await accept(q);
    await pay(orderId, 75000);
    expect(await one("select cancel_cutoff_hours from public.orders where id = $1", [orderId])).toEqual({
      cancel_cutoff_hours: 336,
    });
    // 14 days before an event 10 days out has passed: no refund offered, and cancelling is refused.
    const mine = await as(customerId, () => one("select public.my_order($1) as o", [orderId]));
    expect(mine.o.refund_if_cancelled).toBeNull();
    expect(
      await as(customerId, () => errorCode(db, "select * from public.cancel_my_order($1)", [orderId])),
    ).toBe(FAILED);
    // Kitchens can only pick 12 hours to 14 days.
    expect(
      await as(ownerId, () =>
        errorCode(db, "update public.vendors set catering_cancel_hours = 2 where id = $1", [kitchenId]),
      ),
    ).toBe("23514");
  });
});
