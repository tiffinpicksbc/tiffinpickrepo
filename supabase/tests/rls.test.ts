import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE, seedWaitlist } from "./helpers";
import { CITIES } from "../../src/lib/constants/cities";

let db: pg.Client;
let adminId: string;
let customerId: string;
let vendorId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});

// Every test runs in a transaction that is rolled back, so the database stays clean.
beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  customerId = await createUser(db);
  vendorId = await createUser(db, "vendor");
  await seedWaitlist(db);
});
afterEach(async () => {
  await db.query("rollback");
});

const count = async (sql: string) => Number((await db.query(sql)).rows[0].count);

const WAITLIST_TABLES = ["waitlist_students", "waitlist_vendors"];
const DEMAND_VIEWS = ["student_demand_by_city", "student_demand_by_campus", "student_demand_by_diet"];

describe("anon (public anon key)", () => {
  beforeEach(async () => actAs(db, "anon"));

  it.each([...WAITLIST_TABLES, ...DEMAND_VIEWS, "audit_log", "rate_limits"])("cannot read %s", async (t) => {
    expect(await errorCode(db, `select * from public.${t}`)).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot insert into the waitlists directly (bypassing server checks)", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, city) values ('bot@test.invalid', 'surrey')",
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await errorCode(
        db,
        `insert into public.waitlist_vendors (contact_name, email, phone, city, permit_status)
         values ('x', 'x@test.invalid', '+16045550100', 'surrey', 'no')`,
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot call the rate-limit or admin functions", async () => {
    expect(await errorCode(db, "select public.hit_rate_limit('k', 5, 60)")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select public.is_admin()")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("sees no profiles", async () => {
    expect(await errorCode(db, "select * from public.profiles")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe.each([
  ["customer", () => customerId],
  ["vendor", () => vendorId],
])("%s (signed in, not admin)", (_role, id) => {
  beforeEach(async () => actAs(db, { userId: id() }));

  it.each([...WAITLIST_TABLES, ...DEMAND_VIEWS, "audit_log"])("sees no rows in %s", async (t) => {
    expect(await count(`select count(*) from public.${t}`)).toBe(0);
  });

  it("cannot write to the waitlists", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, campus) values ('x@test.invalid', 'other')",
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "delete from public.waitlist_students")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("sees only their own profile and cannot change their role", async () => {
    const rows = (await db.query("select id from public.profiles")).rows;
    expect(rows).toEqual([{ id: id() }]);
    expect(await errorCode(db, "update public.profiles set role = 'admin' where id = $1", [id()])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("is not an admin", async () => {
    expect((await db.query("select public.is_admin() as a")).rows[0].a).toBe(false);
  });

  it("cannot write to the audit log", async () => {
    expect(
      await errorCode(db, "insert into public.audit_log (actor_id, action) values ($1, 'x')", [id()]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot call the rate-limit function", async () => {
    expect(await errorCode(db, "select public.hit_rate_limit('k', 5, 60)")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("admin", () => {
  beforeEach(async () => actAs(db, { userId: adminId }));

  it("reads both waitlists", async () => {
    expect(await count("select count(*) from public.waitlist_students")).toBe(2);
    expect(await count("select count(*) from public.waitlist_vendors")).toBe(1);
  });

  it("reads demand summaries", async () => {
    const byCity = (await db.query("select city, students from public.student_demand_by_city")).rows;
    expect(byCity).toEqual([{ city: "surrey", students: 2 }]);
    const byCampus = (await db.query("select campus, students from public.student_demand_by_campus")).rows;
    expect(byCampus).toEqual([{ campus: "sfu_surrey", students: 1 }]);
  });

  it("counts someone who picked two diets under each", async () => {
    const byDiet = (await db.query("select diet, students from public.student_demand_by_diet order by diet"))
      .rows;
    expect(byDiet).toEqual([
      { diet: "halal", students: 1 },
      { diet: "non_veg", students: 1 },
      { diet: "veg", students: 1 },
    ]);
  });

  it("reads all profiles but still cannot change roles from the app", async () => {
    expect(await count("select count(*) from public.profiles")).toBeGreaterThanOrEqual(3);
    expect(await errorCode(db, "update public.profiles set role = 'admin' where id = $1", [customerId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("cannot edit or delete waitlist rows", async () => {
    expect(await errorCode(db, "update public.waitlist_students set diets = '{veg}'")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await errorCode(db, "delete from public.waitlist_vendors")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("appends audit entries as themselves only", async () => {
    expect(
      await errorCode(db, "insert into public.audit_log (actor_id, action) values ($1, 'export_csv')", [
        adminId,
      ]),
    ).toBeNull();
    expect(
      await errorCode(db, "insert into public.audit_log (actor_id, action) values ($1, 'export_csv')", [
        customerId,
      ]),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot rewrite or delete the audit log", async () => {
    await db.query("insert into public.audit_log (actor_id, action) values ($1, 'export_csv')", [adminId]);
    expect(await errorCode(db, "update public.audit_log set action = 'x'")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "delete from public.audit_log")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("service role (server)", () => {
  beforeEach(async () => {
    await db.query("set local role service_role");
  });

  it("can add sign-ups to both waitlists, change a place's city, campus, diets and consent, and nothing more", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, city) values ('svc@test.invalid', 'surrey')",
      ),
    ).toBeNull();
    expect(
      await errorCode(
        db,
        `insert into public.waitlist_vendors (contact_name, email, phone, city, permit_status)
         values ('x', 'svc@test.invalid', '+16045550100', 'delta', 'no')`,
      ),
    ).toBeNull();
    // A signed-in customer's own place (the server matches the account's email).
    expect(
      await errorCode(
        db,
        "update public.waitlist_students set diets = '{veg}' where email = 'svc@test.invalid'",
      ),
    ).toBeNull();
    expect(
      await errorCode(
        db,
        "update public.waitlist_students set email = 'x@test.invalid' where email = 'svc@test.invalid'",
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "delete from public.waitlist_vendors")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.profiles")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.audit_log")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.rate_limits")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("keeps a typed town, alone for a town outside our cities, and still needs a city or a town", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, town) values ('far@test.invalid', 'Kamloops')",
      ),
    ).toBeNull();
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, city, town) values ('near@test.invalid', 'surrey', 'Newton')",
      ),
    ).toBeNull();
    expect(
      await errorCode(
        db,
        "update public.waitlist_students set city = 'delta', town = 'Ladner' where email = 'near@test.invalid'",
      ),
    ).toBeNull();
    expect(
      await errorCode(db, "insert into public.waitlist_students (email) values ('none@test.invalid')"),
    ).toBe("23514");
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, town) values ('x@test.invalid', 'K')",
      ),
    ).toBe("23514");
  });

  it("enforces the rate limit per key", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push((await db.query("select public.hit_rate_limit('test-key', 3, 600) as ok")).rows[0].ok);
    }
    expect(results).toEqual([true, true, true, false]);
    expect((await db.query("select public.hit_rate_limit('other-key', 3, 600) as ok")).rows[0].ok).toBe(true);
  });
});

describe("privileges on new tables", () => {
  it("are none by default, so each migration must grant what it needs", async () => {
    await db.query("create table public.privilege_probe (id int)");
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await db.query(
        "select has_table_privilege($1, 'public.privilege_probe', 'select') as ok",
        [role],
      );
      expect(rows[0].ok).toBe(false);
    }
  });
});

describe("table constraints", () => {
  it("accepts known diets, none, or several, and rejects anything else", async () => {
    const insert = (diets: string) =>
      errorCode(db, "insert into public.waitlist_students (email, city, diets) values ($1, 'surrey', $2)", [
        `diet-${diets}@test.invalid`,
        diets,
      ]);
    expect(await insert("{}")).toBeNull();
    expect(await insert("{veg,non_veg,jain,halal}")).toBeNull();
    expect(await insert("{keto}")).toBe("23514");
    expect(await insert("{no_preference}")).toBe("23514");
  });

  it("rejects a customer without a city, postal prefix or campus", async () => {
    expect(
      await errorCode(db, "insert into public.waitlist_students (email) values ('z@test.invalid')"),
    ).toBe("23514");
  });

  it("rejects consent without proof", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, campus, consent_email) values ('z@test.invalid', 'other', true)",
      ),
    ).toBe("23514");
  });

  it("accepts every service-area city and rejects anything else", async () => {
    for (const city of CITIES.map((c) => c.value)) {
      expect(
        await errorCode(db, "insert into public.waitlist_students (email, city) values ($1, $2)", [
          `${city}@test.invalid`,
          city,
        ]),
      ).toBeNull();
    }
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, city) values ('z@test.invalid', 'Surrey')",
      ),
    ).toBe("23503");
    expect(
      await errorCode(
        db,
        `insert into public.waitlist_vendors (contact_name, email, phone, city, permit_status)
         values ('x', 'z@test.invalid', '+16045550100', 'seattle', 'no')`,
      ),
    ).toBe("23503");
  });

  it("rejects a full postal code (only the prefix may be stored)", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, postal_prefix) values ('z@test.invalid', 'V3W 1A1')",
      ),
    ).toBe("23514");
  });

  it("treats emails case-insensitively for duplicates", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.waitlist_students (email, campus) values ('S1@TEST.INVALID', 'other')",
      ),
    ).toBe("23505");
  });
});

describe("RLS coverage", () => {
  it("has RLS enabled on every table in public", async () => {
    const { rows } = await db.query(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });
});
