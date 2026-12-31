import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Kitchens not on Tiffin Picks yet (founder, 2026-12-31): anyone reads public fields through functions; signed-in
// customers save them, ask them to join and opt in to price alerts; admins see counts only.

let db: pg.Client;
let adminId: string;
let userId: string;
let otherId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  userId = await createUser(db);
  otherId = await createUser(db);
});
afterEach(async () => {
  await db.query("rollback");
});

const reset = () => db.query("reset role");
const as = async (who: string | "anon", sql: string, params: unknown[] = []) => {
  await actAs(db, who === "anon" ? "anon" : { userId: who });
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await reset();
  }
};
const attempt = async (who: string | "anon", sql: string, params: unknown[] = []) => {
  await actAs(db, who === "anon" ? "anon" : { userId: who });
  try {
    return await errorCode(db, sql, params);
  } finally {
    await reset();
  }
};
const KITCHEN = "sample-outside-surrey";

describe("outside kitchens", () => {
  it("are read through functions only, by anyone, with no removed kitchens", async () => {
    const list = await as(
      "anon",
      "select id, phone, requests from public.outside_kitchen_list() order by id",
    );
    expect(list).toEqual([
      { id: "sample-outside-burnaby", phone: null, requests: 0 },
      { id: KITCHEN, phone: "604-555-0181", requests: 0 },
    ]);
    expect(await attempt("anon", "select id from public.outside_kitchens")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await as(userId, "select id from public.outside_kitchens")).toEqual([]);
    expect((await as(adminId, "select id from public.outside_kitchens")).length).toBe(2);
    await db.query(
      "update public.outside_kitchens set removed_at = now() where id = 'sample-outside-burnaby'",
    );
    expect(await as("anon", "select id from public.outside_kitchen_list()")).toEqual([{ id: KITCHEN }]);
    expect(await as("anon", "select id from public.outside_kitchen('sample-outside-burnaby')")).toEqual([]);
    expect(
      await attempt(userId, "insert into public.outside_kitchens (id, name) values ('x-y', 'Nope')"),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("refuse cities we don't serve", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.outside_kitchens (id, name, serves) values ('bad-city', 'Bad', '{kelowna}')",
      ),
    ).toBe("23514");
  });

  it("are saved and asked for once per customer, known kitchens only, signed in only", async () => {
    expect(await attempt("anon", "select public.save_outside_kitchen($1)", [KITCHEN])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await attempt(userId, "select public.save_outside_kitchen('not-a-kitchen')")).toBe("P0002");
    await as(userId, "select public.save_outside_kitchen($1)", [KITCHEN]);
    await as(userId, "select public.save_outside_kitchen($1)", [KITCHEN]);
    expect(await as(userId, "select public.request_outside_kitchen($1) as n", [KITCHEN])).toEqual([{ n: 1 }]);
    expect(await as(userId, "select public.request_outside_kitchen($1) as n", [KITCHEN])).toEqual([{ n: 1 }]);
    expect(await as(otherId, "select public.request_outside_kitchen($1) as n", [KITCHEN])).toEqual([
      { n: 2 },
    ]);
    expect(await as(userId, "select id, gone, requested from public.my_saved_kitchens()")).toEqual([
      { id: KITCHEN, gone: false, requested: true },
    ]);
    expect(await as(userId, "select kitchen_id, saved, requested from public.my_outside_marks()")).toEqual([
      { kitchen_id: KITCHEN, saved: true, requested: true },
    ]);
    expect(await as(otherId, "select id from public.my_saved_kitchens()")).toEqual([]);
    // tables: own rows only, never written directly
    expect((await as(otherId, "select * from public.outside_kitchen_saves")).length).toBe(0);
    expect((await as(otherId, "select * from public.outside_kitchen_requests")).length).toBe(1);
    expect(
      await attempt(
        userId,
        "insert into public.outside_kitchen_saves (customer_id, kitchen_id) values ($1, $2)",
        [userId, "sample-outside-burnaby"],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await as("anon", "select requests from public.outside_kitchen($1)", [KITCHEN])).toEqual([
      { requests: 2 },
    ]);
    // a kitchen that left the list stays saved and shows as gone
    await db.query("update public.outside_kitchens set removed_at = now() where id = $1", [KITCHEN]);
    expect(await as(userId, "select gone from public.my_saved_kitchens()")).toEqual([{ gone: true }]);
    await as(userId, "select public.save_outside_kitchen($1, false)", [KITCHEN]);
    expect(await as(userId, "select id from public.my_saved_kitchens()")).toEqual([]);
  });

  it("send price alerts only to customers who opted in and saved that kitchen, and stop by link", async () => {
    await as(userId, "select public.save_outside_kitchen($1)", [KITCHEN]);
    await as(otherId, "select public.save_outside_kitchen($1)", [KITCHEN]);
    await as(userId, "select public.set_price_alerts(true, 'Email me when prices change.', 'v1')");
    const [{ unsubscribe_token: token }] = await as(
      userId,
      "select unsubscribe_token from public.price_alerts",
    );
    expect(await as(otherId, "select * from public.price_alerts")).toEqual([]);
    expect(await attempt(userId, "select * from public.price_alert_recipients($1)", [[KITCHEN]])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    const recipients = await db.query(
      "select customer_id, kitchen_id from public.price_alert_recipients($1)",
      [[KITCHEN]],
    );
    expect(recipients.rows).toEqual([{ customer_id: userId, kitchen_id: KITCHEN }]);
    expect(await as("anon", "select public.stop_price_alerts($1) as ok", [token])).toEqual([{ ok: true }]);
    expect(
      await as("anon", "select public.stop_price_alerts('00000000-0000-0000-0000-000000000000') as ok"),
    ).toEqual([{ ok: false }]);
    expect((await db.query("select * from public.price_alert_recipients($1)", [[KITCHEN]])).rows).toEqual([]);
    // ticking again starts them again
    await as(userId, "select public.set_price_alerts(true, 'Email me when prices change.', 'v1')");
    expect((await db.query("select * from public.price_alert_recipients($1)", [[KITCHEN]])).rows.length).toBe(
      1,
    );
    await as(userId, "select public.set_price_alerts(false, '', '')");
    expect((await db.query("select * from public.price_alert_recipients($1)", [[KITCHEN]])).rows).toEqual([]);
  });

  it("show admins demand counts, never who asked", async () => {
    await as(userId, "select public.request_outside_kitchen($1)", [KITCHEN]);
    await as(otherId, "select public.save_outside_kitchen($1)", [KITCHEN]);
    expect(await attempt(userId, "select * from public.outside_kitchen_demand()")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    const [top] = await as(adminId, "select id, requests, saves from public.outside_kitchen_demand()");
    expect(top).toEqual({ id: KITCHEN, requests: 1, saves: 1 });
  });
});
