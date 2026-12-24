import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Customer communities (founder, 2026-12-23): groups where customers gather, admin only.

let db: pg.Client;
let adminId: string;
let userId: string;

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
});
afterEach(async () => {
  await db.query("rollback");
});

const reset = () => db.query("reset role");
const as = async (who: string, sql: string, params: unknown[] = []) => {
  await actAs(db, { userId: who });
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await reset();
  }
};
const add = (link: string) =>
  as(
    adminId,
    "select public.add_community('SAMPLE Indian Students', 'facebook_group', $1, 'surrey', 'SFU Surrey') as id",
    [link],
  );

describe("customer communities", () => {
  it("are added once per link by admins, and read by admins only", async () => {
    const [{ id }] = await add("https://www.facebook.com/groups/sample123/");
    expect(id).toBeTruthy();
    // The same group under another form of its link is refused (null).
    expect(await add("http://facebook.com/groups/sample123?ref=x")).toEqual([{ id: null }]);
    expect(await as(adminId, "select name, city, campus, status from public.customer_communities")).toEqual([
      { name: "SAMPLE Indian Students", city: "surrey", campus: "SFU Surrey", status: "to_contact" },
    ]);
    expect(await as(userId, "select id from public.customer_communities")).toEqual([]);
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.customer_communities")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
  });

  it("record searches and add what they found, skipping known links and unknown cities", async () => {
    await add("https://facebook.com/groups/known");
    const found = JSON.stringify([
      {
        name: "SAMPLE Known",
        kind: "facebook_group",
        link: "https://facebook.com/groups/known",
        city: "surrey",
      },
      {
        name: "SAMPLE New",
        kind: "student_group",
        link: "https://instagram.com/sample.new",
        city: "nowhere",
      },
    ]);
    expect(
      await as(adminId, "select public.add_found_communities('SFU Surrey', 2, 40, $1) as n", [found]),
    ).toEqual([{ n: 1 }]);
    expect(
      await as(
        adminId,
        "select name, city, found_by from public.customer_communities where found_by = 'search'",
      ),
    ).toEqual([{ name: "SAMPLE New", city: null, found_by: "search" }]);
    expect(
      await as(adminId, "select place, searches, results, added from public.community_searches"),
    ).toEqual([{ place: "SFU Surrey", searches: 2, results: 40, added: 1 }]);
  });

  it("change status through the function only, audited", async () => {
    const [{ id }] = await add("https://facebook.com/groups/s");
    await as(adminId, "select public.set_community_status($1, 'posted', 'Posted the launch note')", [id]);
    expect(await as(adminId, "select status, notes from public.customer_communities")).toEqual([
      { status: "posted", notes: "Posted the launch note" },
    ]);
    const audit = await db.query("select action from public.audit_log where target_id = $1 order by id", [
      id,
    ]);
    expect(audit.rows.map((r) => r.action)).toEqual(["add_community", "set_community_status"]);

    await actAs(db, { userId });
    expect(await errorCode(db, "select public.set_community_status($1, 'posted')", [id])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await reset();
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "update public.customer_communities set status = 'posted'")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await reset();
  });
});
