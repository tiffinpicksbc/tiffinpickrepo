import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Daily Stripe reconciliation: findings are admin-only; only the server writes them; admins mark them checked.

let db: pg.Client;
let adminId: string;
let ownerId: string;
let kitchenId: string;
let findingId: string;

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

beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, stripe_account_id)
       values ($1, 'Balance Kitchen', 'surrey', '+16045550155', 'draft', 'acct_recon') returning id`,
      [ownerId],
    )
  ).id;
  await db.query(
    `insert into public.ledger_entries (vendor_id, kind, amount_cents, stripe_object_id) values
       ($1, 'charge', 3000, 'ch_r1'), ($1, 'application_fee', -450, 'fee_r1'), ($1, 'dispute', -3000, 'dp_r1')`,
    [kitchenId],
  );
  findingId = (
    await one(
      `insert into public.reconciliation_findings (run_on, kind, subject, vendor_id, expected_cents, actual_cents)
       values (current_date, 'kitchen_balance', $1::text, $1::uuid, 2550, 100) returning id`,
      [kitchenId],
    )
  ).id;
});

describe("reconciliation findings", () => {
  it("are read by admins only", async () => {
    await actAs(db, { userId: adminId });
    expect(
      (await db.query("select id from public.reconciliation_findings where id = $1", [findingId])).rowCount,
    ).toBe(1);
    await db.query("reset role");
    await actAs(db, { userId: ownerId });
    expect(
      (await db.query("select id from public.reconciliation_findings where id = $1", [findingId])).rowCount,
    ).toBe(0);
    await db.query("reset role");
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.reconciliation_findings")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("cannot be written by signed-in users, even admins", async () => {
    await actAs(db, { userId: adminId });
    expect(
      await errorCode(
        db,
        `insert into public.reconciliation_findings (run_on, kind, subject, expected_cents, actual_cents)
         values (current_date, 'refund_total', 'ch_x', 0, 1)`,
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("are marked checked by an admin with a note, once, and audited", async () => {
    await actAs(db, { userId: ownerId });
    expect(
      await errorCode(db, `select public.resolve_reconciliation_finding('${findingId}', 'Looks fine')`),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, `select public.resolve_reconciliation_finding('${findingId}', ' ')`)).toBe(
      "P0001",
    );
    await db.query(`select public.resolve_reconciliation_finding('${findingId}', 'Payout was in transit')`);
    expect(await errorCode(db, `select public.resolve_reconciliation_finding('${findingId}', 'Again')`)).toBe(
      "P0002",
    );
    await db.query("reset role");
    expect(
      await one("select resolved_by, resolution_note from public.reconciliation_findings where id = $1", [
        findingId,
      ]),
    ).toEqual({ resolved_by: adminId, resolution_note: "Payout was in transit" });
    expect(
      (await one("select count(*)::int as n from public.audit_log where target_id = $1", [findingId])).n,
    ).toBe(1);
  });
});

describe("the job's book-keeping functions", () => {
  it("are for the server only", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select * from public.kitchen_ledger_balances()")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await errorCode(db, "select * from public.ledger_for_charges('{ch_r1}', '{pi_x}')")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("give a kitchen's ledger balance without dispute records, and each charge's books", async () => {
    await db.query("set local role service_role");
    expect(
      await one(
        "select balance_cents::int as b, rounding_allowance_cents::int as r from public.kitchen_ledger_balances() where vendor_id = $1",
        [kitchenId],
      ),
    ).toEqual({ b: 2550, r: 0 });
    expect(
      (
        await db.query(
          "select charge_id, recorded from public.ledger_for_charges('{ch_r1,ch_none}', '{pi_a,pi_b}')",
        )
      ).rows,
    ).toEqual([
      { charge_id: "ch_r1", recorded: true },
      { charge_id: "ch_none", recorded: false },
    ]);
  });
});
