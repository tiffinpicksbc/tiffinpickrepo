import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Kitchen prospects (founder, 2026-12-23): admin-only list of tiffin services to invite; the public sees counts only.

let db: pg.Client;
let adminId: string;
let customerId: string;
let id: string;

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
  await db.query("delete from public.kitchen_prospects");
  id = (
    await db.query(
      `insert into public.kitchen_prospects (name, kind, base_city, serves, website, source_url, checked_on)
       values ('SAMPLE Tiffin', 'tiffin_service', 'surrey', array['surrey','delta'], 'https://sample.invalid/',
               'https://sample.invalid/', current_date) returning id`,
    )
  ).rows[0].id;
});
afterEach(async () => {
  await db.query("rollback");
});

const reset = () => db.query("reset role");
const as = async (who: "anon" | string, sql: string, params: unknown[] = []) => {
  await actAs(db, who === "anon" ? "anon" : { userId: who });
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await reset();
  }
};

describe("the prospect list", () => {
  it("is read by admins only", async () => {
    expect(await as(adminId, "select name from public.kitchen_prospects")).toEqual([
      { name: "SAMPLE Tiffin" },
    ]);
    expect(await as(customerId, "select name from public.kitchen_prospects")).toEqual([]);
    await actAs(db, "anon");
    expect(await errorCode(db, "select name from public.kitchen_prospects")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
  });

  it("can't be written directly by anyone signed in", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "update public.kitchen_prospects set status = 'joined'")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await reset();
  });

  it("only lists service cities as delivery areas", async () => {
    expect(
      await errorCode(db, "update public.kitchen_prospects set serves = array['toronto'] where id = $1", [
        id,
      ]),
    ).toBe("23514");
  });
});

describe("status changes", () => {
  it("are made by admins and audited", async () => {
    await as(adminId, "select public.set_prospect_status($1, 'contacted', ' Emailed them ')", [id]);
    const row = (await db.query("select status, notes from public.kitchen_prospects where id = $1", [id]))
      .rows[0];
    expect(row).toEqual({ status: "contacted", notes: "Emailed them" });
    const audit = await db.query(
      "select actor_id from public.audit_log where action = 'set_prospect_status' and target_id = $1",
      [id],
    );
    expect(audit.rows).toEqual([{ actor_id: adminId }]);
  });

  it("are refused for everyone else and for unknown statuses", async () => {
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select public.set_prospect_status($1, 'contacted', null)", [id])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await reset();
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.set_prospect_status($1, 'bribed', null)", [id])).toBe("23514");
    await reset();
  });
});

describe("Check for updates", () => {
  it("stores what was found, and applying it adds contacts and service cities only", async () => {
    const found = {
      phone: "+1 604-555-0123",
      email: "hello@sample.invalid",
      serves: ["richmond", "seattle"],
    };
    await as(adminId, "select public.record_prospect_check($1, $2)", [id, found]);
    let row = (
      await db.query("select phone, serves, latest_check from public.kitchen_prospects where id = $1", [id])
    ).rows[0];
    expect(row.phone).toBeNull();
    expect(row.latest_check).toEqual(found);

    await as(adminId, "select public.apply_prospect_check($1)", [id]);
    row = (await db.query("select phone, email, serves from public.kitchen_prospects where id = $1", [id]))
      .rows[0];
    expect(row).toEqual({
      phone: "+1 604-555-0123",
      email: "hello@sample.invalid",
      serves: ["delta", "richmond", "surrey"],
    });
    const audit = await db.query("select 1 from public.audit_log where action = 'apply_prospect_check'");
    expect(audit.rowCount).toBe(1);
  });

  it("can't apply a failed check, and only admins can run either", async () => {
    await as(adminId, "select public.record_prospect_check($1, $2)", [id, { error: "No answer" }]);
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.apply_prospect_check($1)", [id])).toBe("22023");
    await reset();
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select public.record_prospect_check($1, '{}')", [id])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await errorCode(db, "select public.apply_prospect_check($1)", [id])).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
  });
});

describe("public counts", () => {
  it("give anyone how many services deliver to each city, never names, leaving out declined, do-not-contact and joined", async () => {
    await db.query(
      `insert into public.kitchen_prospects (name, kind, serves, source_url, checked_on, status) values
       ('SAMPLE Two', 'restaurant', array['surrey'], 'https://sample.invalid/2', current_date, 'interested'),
       ('SAMPLE Three', 'tiffin_service', array['surrey'], 'https://sample.invalid/3', current_date, 'do_not_contact'),
       ('SAMPLE Four', 'tiffin_service', array['surrey'], 'https://sample.invalid/4', current_date, 'joined')`,
    );
    const counts = await as("anon", "select city, services from public.prospect_city_counts() order by city");
    expect(counts).toEqual([
      { city: "delta", services: 1 },
      { city: "surrey", services: 2 },
    ]);
  });
});
