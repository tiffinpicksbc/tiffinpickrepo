import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Plan templates (founder, 2026-12-23): admins manage them; signed-in kitchens read the active ones.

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
const save = `select public.save_plan_template('SAMPLE plan', 'weekly', 5, 'Dal, rice', '5 meals', 5) as id`;

describe("plan templates", () => {
  it("start with the ready-made set", async () => {
    const rows = await as(userId, "select name from public.plan_templates order by sort_order");
    expect(rows[0]).toEqual({ name: "Single tiffin" });
    expect(rows.length).toBeGreaterThanOrEqual(8);
  });

  it("are added, changed and hidden by admins only, with an audit entry", async () => {
    const [{ id }] = await as(adminId, save);
    await as(
      adminId,
      `select public.save_plan_template('SAMPLE plan 2', 'monthly', 20, 'Dal', null, 1, $1)`,
      [id],
    );
    await as(adminId, "select public.set_plan_template_active($1, false)", [id]);
    // Hidden: the admin still sees it, a signed-in kitchen doesn't.
    expect(
      await as(adminId, "select name, kind, meals, active from public.plan_templates where id = $1", [id]),
    ).toEqual([{ name: "SAMPLE plan 2", kind: "monthly", meals: 20, active: false }]);
    expect(await as(userId, "select id from public.plan_templates where id = $1", [id])).toEqual([]);
    const audit = await db.query("select action from public.audit_log where target_id = $1 order by id", [
      id,
    ]);
    expect(audit.rows.map((r) => r.action)).toEqual([
      "save_plan_template",
      "save_plan_template",
      "set_plan_template_active",
    ]);

    await actAs(db, { userId });
    expect(await errorCode(db, save)).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "update public.plan_templates set meals = 2")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "delete from public.plan_templates")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
  });

  it("are not readable without signing in", async () => {
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.plan_templates")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
  });
});
