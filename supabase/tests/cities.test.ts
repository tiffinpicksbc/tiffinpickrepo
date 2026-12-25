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
    const fromDb = (
      await rows("select city, orders_open from public.service_cities where built_in order by city")
    ).map((r) => r.city);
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

  it("opens a city by itself once a listed kitchen delivers there, unless an admin paused it", async () => {
    await db.query("update public.service_cities set orders_open = true where true");
    const open = await openCities();
    expect(open).toContain("surrey"); // sample kitchens deliver here
    expect(open).not.toContain("abbotsford"); // no listed kitchen yet
    await db.query("update public.service_cities set orders_open = false where city = 'surrey'");
    expect(await openCities()).not.toContain("surrey");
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

describe("adding a city", () => {
  const add = (label: string, region = "metro_vancouver", authority = "vch") =>
    db.query("select public.add_service_city($1, $2, $3) as city", [label, region, authority]);

  it("is done by admins: the city is on the list, ordering on (opens once a kitchen delivers), and logged", async () => {
    await actAs(db, { userId: adminId });
    expect((await add("  Squamish ")).rows[0].city).toBe("squamish");
    expect((await add("Salt Spring Island", "fraser_valley", "fraser")).rows[0].city).toBe(
      "salt_spring_island",
    );
    await reset();
    const city = await one("select * from public.service_cities where city = 'squamish'");
    expect(city).toMatchObject({
      built_in: false,
      label: "Squamish",
      region: "metro_vancouver",
      orders_open: true,
    });
    expect(city.added_by).toBe(adminId);
    expect((await one("select public.is_service_city('squamish') as ok")).ok).toBe(true);
    // Anyone can read the list.
    await actAs(db, "anon");
    const list = await rows("select city, built_in, label from public.service_city_list()");
    await reset();
    expect(list).toContainEqual({ city: "squamish", built_in: false, label: "Squamish" });
    expect(list.filter((c) => c.built_in)).toHaveLength(CITIES.length);
    // A kitchen can deliver there.
    const [{ id: vendorId }] = await rows(
      `insert into public.vendors (owner_id, business_name, base_city, phone, slug)
       values ($1, 'Squamish Kitchen', 'squamish', '+16045550100', 'squamish-kitchen') returning id`,
      [ownerId],
    );
    await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'squamish')", [vendorId]);
    const log = await one(
      "select action, target_id, actor_id from public.audit_log where action = 'add_service_city' and target_id = 'squamish'",
    );
    expect(log).toEqual({ action: "add_service_city", target_id: "squamish", actor_id: adminId });
  });

  it("refuses a city already on the list, bad names, regions and authorities", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.add_service_city('Surrey', 'metro_vancouver', 'fraser')")).toBe(
      "23505",
    );
    expect(await errorCode(db, "select public.add_service_city('1', 'metro_vancouver', 'fraser')")).toBe(
      "22023",
    );
    expect(await errorCode(db, "select public.add_service_city('Kamloops', 'interior', 'fraser')")).toBe(
      "23514",
    );
    expect(
      await errorCode(db, "select public.add_service_city('Kamloops', 'fraser_valley', 'interior')"),
    ).toBe("23514");
  });

  it("gets a map centre for Use my location from admins only, inside our area, and lists it", async () => {
    await actAs(db, { userId: adminId });
    await add("Agassiz", "fraser_valley", "fraser");
    await db.query("select public.set_city_centre('agassiz', 49.233, -121.768)");
    // Built-in centres live in code; far away is refused.
    expect(await errorCode(db, "select public.set_city_centre('surrey', 49.1, -122.8)")).toBe("22023");
    expect(await errorCode(db, "select public.set_city_centre('agassiz', 50.7, -120.3)")).toBe("23514");
    await reset();
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(await errorCode(db, "select public.set_city_centre('agassiz', 49.2, -121.7)")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      await reset();
    }
    await actAs(db, "anon");
    const [agassiz] = await rows(
      "select centre_lat, centre_lng from public.service_city_list() where city = 'agassiz'",
    );
    await reset();
    expect(agassiz).toEqual({ centre_lat: 49.233, centre_lng: -121.768 });
    expect(
      await one(
        "select count(*)::int as n from public.audit_log where action = 'set_city_centre' and target_id = 'agassiz'",
      ),
    ).toEqual({ n: 1 });
  });

  it("is refused to customers, kitchens and anon", async () => {
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(
        await errorCode(db, "select public.add_service_city('Squamish', 'metro_vancouver', 'vch')"),
      ).toBe(INSUFFICIENT_PRIVILEGE);
      await reset();
    }
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.add_service_city('Squamish', 'metro_vancouver', 'vch')")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("leaves cities off the list unusable", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.vendor_zones (vendor_id, city) values (gen_random_uuid(), 'toronto')",
      ),
    ).toBe("23503");
  });
});
