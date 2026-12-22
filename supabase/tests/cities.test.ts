import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CITIES } from "../../src/lib/constants/cities";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// City switches (reliability): ordering opens one city at a time.

let db: pg.Client;
let adminId: string;
let customerId: string;
let ownerId: string;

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
});
afterEach(async () => {
  await db.query("rollback");
});

const rows = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
const one = async (sql: string, params: unknown[] = []) => (await rows(sql, params))[0];
const reset = () => db.query("reset role");
const openCities = async () => (await rows("select * from public.open_cities() as c")).map((r) => r.c);
const asAdmin = async (sql: string, params: unknown[] = []) => {
  await actAs(db, { userId: adminId });
  const result = await rows(sql, params);
  await reset();
  return result;
};

describe("service cities", () => {
  it("hold every city in src/lib/constants/cities.ts, all closed to start", async () => {
    const fromCode = CITIES.map((c) => c.value).sort();
    const fromDb = (await rows("select city, orders_open from public.service_cities order by city")).map(
      (r) => r.city,
    );
    expect(fromDb).toEqual(fromCode);
    // The table starts closed (the local seed may open cities for development; the migration never does).
    const created = await rows(
      "select city from public.service_cities where orders_open and updated_by is null and opened_at is null",
    );
    expect(created).toEqual([]);
  });

  it("refuse cities outside the service area", async () => {
    expect(await errorCode(db, "insert into public.service_cities (city) values ('toronto')")).toBe("23514");
  });
});

describe("opening and closing a city", () => {
  it("is done by admins, recorded in the audit log, and shows in open_cities()", async () => {
    await db.query("update public.service_cities set orders_open = false, opened_at = null");
    expect(await openCities()).toEqual([]);
    expect(await asAdmin("select public.set_city_orders_open('surrey', true) as open")).toEqual([
      { open: true },
    ]);
    expect(await openCities()).toEqual(["surrey"]);
    const city = await one("select opened_at, updated_by from public.service_cities where city = 'surrey'");
    expect(city.opened_at).not.toBeNull();
    expect(city.updated_by).toBe(adminId);

    // Turning it on again changes nothing and logs nothing.
    await asAdmin("select public.set_city_orders_open('surrey', true)");
    await asAdmin("select public.set_city_orders_open('surrey', false)");
    expect(await openCities()).toEqual([]);
    expect(
      (await one("select opened_at from public.service_cities where city = 'surrey'")).opened_at,
    ).toBeNull();
    const log = await rows(
      "select action, target_id, actor_id from public.audit_log where target_table = 'service_cities' order by id",
    );
    expect(log).toEqual([
      { action: "open_city_orders", target_id: "surrey", actor_id: adminId },
      { action: "close_city_orders", target_id: "surrey", actor_id: adminId },
    ]);
  });

  it("refuses unknown cities", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.set_city_orders_open('toronto', true)")).toBe("P0001");
  });

  it("is refused to customers, kitchens and anon", async () => {
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(await errorCode(db, "select public.set_city_orders_open('surrey', true)")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      expect(await errorCode(db, "update public.service_cities set orders_open = true")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      await reset();
    }
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.set_city_orders_open('surrey', true)")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("cannot be written directly, even by admins", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "update public.service_cities set orders_open = true")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });
});

describe("reading cities", () => {
  beforeEach(async () => {
    await db.query(
      "update public.service_cities set orders_open = (city = 'delta'), opened_at = case when city = 'delta' then now() end",
    );
  });

  it("open_cities() and city_orders_open() answer anyone", async () => {
    for (const who of ["anon", { userId: customerId }] as const) {
      await actAs(db, who);
      expect(await openCities()).toEqual(["delta"]);
      expect(
        await one(
          "select public.city_orders_open('delta') as a, public.city_orders_open('surrey') as b, public.city_orders_open('toronto') as c",
        ),
      ).toEqual({ a: true, b: false, c: false });
      await reset();
    }
  });

  it("the table itself is read by admins only", async () => {
    expect(await asAdmin("select city from public.service_cities")).toHaveLength(29);
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(await rows("select city from public.service_cities")).toEqual([]);
      await reset();
    }
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.service_cities")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
