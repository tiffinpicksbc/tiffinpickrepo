import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Scheduled jobs (reliability): job runs recorded once a day, permit reminders and health counts.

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
const asServiceRole = () => db.query("set local role service_role");
const reset = () => db.query("reset role");

/** An approved kitchen whose checked permit expires in `days` days (Vancouver time). */
async function kitchenExpiringIn(days: number, owner = ownerId) {
  const { id } = await one(
    `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
       permit_expires_on, payouts_enabled)
     values ($1, 'Reminder Kitchen', 'surrey', '+16045550177', 'approved', now(), public.vancouver_today() + $2::int,
       true)
     returning id`,
    [owner, days],
  );
  return id as string;
}

describe("job runs", () => {
  it("run once a day: a second start does nothing until the first fails", async () => {
    await asServiceRole();
    const first = (await one("select public.start_job_run('test-job') as id")).id;
    expect(first).not.toBeNull();
    // Running now: a retried call must not start it again.
    expect((await one("select public.start_job_run('test-job') as id")).id).toBeNull();

    await db.query("select public.finish_job_run($1, false, '{}', 'boom')", [first]);
    const retry = (await one("select public.start_job_run('test-job') as id")).id;
    expect(retry).toBe(first);
    await db.query(`select public.finish_job_run($1, true, '{"sent":2}', null)`, [first]);
    expect((await one("select public.start_job_run('test-job') as id")).id).toBeNull();

    const run = await one(
      "select status, attempts, result, error, run_on::text from public.job_runs where id = $1",
      [first],
    );
    const today = (await one("select public.vancouver_today()::text as d")).d;
    expect(run).toEqual({
      status: "succeeded",
      attempts: 2,
      result: { sent: 2 },
      error: null,
      run_on: today,
    });
  });

  it("start again when a run was left running for more than 15 minutes", async () => {
    await asServiceRole();
    const id = (await one("select public.start_job_run('stuck-job') as id")).id;
    await db.query("update public.job_runs set started_at = now() - interval '16 minutes' where id = $1", [
      id,
    ]);
    expect((await one("select public.start_job_run('stuck-job') as id")).id).toBe(id);
  });

  it("refuse badly formed job names", async () => {
    await asServiceRole();
    expect(await errorCode(db, "select public.start_job_run('Bad Name')")).toBe("23514");
  });

  it("are read by admins only", async () => {
    await asServiceRole();
    await db.query("select public.start_job_run('test-job')");
    await reset();

    await actAs(db, { userId: adminId });
    expect(await rows("select job from public.job_runs where job = 'test-job'")).toHaveLength(1);
    await reset();
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(await rows("select job from public.job_runs")).toEqual([]);
      await reset();
    }
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.job_runs")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("are written by the service role only", async () => {
    for (const who of ["anon", { userId: adminId }] as const) {
      await actAs(db, who);
      expect(await errorCode(db, "select public.start_job_run('test-job')")).toBe(INSUFFICIENT_PRIVILEGE);
      expect(await errorCode(db, "select public.finish_job_run(1, true, '{}', null)")).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
      expect(
        await errorCode(db, "insert into public.job_runs (job, run_on) values ('test-job', current_date)"),
      ).toBe(INSUFFICIENT_PRIVILEGE);
      await reset();
    }
  });
});

describe("permit reminders", () => {
  const queue = async () => {
    await asServiceRole();
    const r = await rows(
      "select vendor_id, owner_email, days_before, permit_expires_on::text from public.queue_permit_reminders()",
    );
    await reset();
    return r;
  };

  it("go out at 30, 14 and 3 days before the permit expires, each once", async () => {
    const in20 = await kitchenExpiringIn(20);
    const in10 = await kitchenExpiringIn(10, await createUser(db, "vendor"));
    const in3 = await kitchenExpiringIn(3, await createUser(db, "vendor"));
    const in40 = await kitchenExpiringIn(40, await createUser(db, "vendor"));

    const due = await queue();
    const step = Object.fromEntries(due.map((r) => [r.vendor_id, r.days_before]));
    expect(step).toEqual({ [in20]: 30, [in10]: 14, [in3]: 3 });
    expect(step[in40]).toBeUndefined();
    expect(due.find((r) => r.vendor_id === in20)?.owner_email).toBe(`${ownerId}@test.invalid`);

    // Not emailed yet: offered again, without a second record.
    expect(await queue()).toHaveLength(3);
    expect((await one("select count(*)::int as n from public.permit_reminders")).n).toBe(3);

    // Once emailed, they are not offered again.
    await asServiceRole();
    await db.query("update public.permit_reminders set emailed_at = now()");
    await reset();
    expect(await queue()).toEqual([]);
  });

  it("skip kitchens that are not approved, deleted or already expired", async () => {
    const paused = await kitchenExpiringIn(10);
    await db.query("update public.vendors set status = 'suspended' where id = $1", [paused]);
    const gone = await kitchenExpiringIn(10, await createUser(db, "vendor"));
    await db.query("update public.vendors set deleted_at = now() where id = $1", [gone]);
    await kitchenExpiringIn(-1, await createUser(db, "vendor"));
    expect(await queue()).toEqual([]);
  });

  it("start again for a renewed permit", async () => {
    const id = await kitchenExpiringIn(5);
    await queue();
    await db.query(
      "update public.vendors set permit_expires_on = public.vancouver_today() + 12 where id = $1",
      [id],
    );
    expect((await queue()).map((r) => r.days_before)).toEqual([14]);
  });

  it("are read by admins only, and queued by the service role only", async () => {
    await kitchenExpiringIn(10);
    await queue();
    await actAs(db, { userId: adminId });
    expect(await rows("select id from public.permit_reminders")).toHaveLength(1);
    await reset();
    await actAs(db, { userId: ownerId });
    expect(await rows("select id from public.permit_reminders")).toEqual([]);
    expect(await errorCode(db, "select * from public.queue_permit_reminders()")).toBe(INSUFFICIENT_PRIVILEGE);
    await reset();
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.permit_reminders")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select * from public.queue_permit_reminders()")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});

describe("health counts", () => {
  it("return counts only, to the service role only", async () => {
    await asServiceRole();
    const counts = (await one("select public.job_health_counts() as c")).c;
    expect(Object.keys(counts).sort()).toEqual(["listed_kitchens", "open_orders"]);
    expect(typeof counts.listed_kitchens).toBe("number");
    await reset();
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.job_health_counts()")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
