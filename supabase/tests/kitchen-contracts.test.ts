import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Kitchen contracts (founder, 2026-12-23): written and sent by admins, read and signed by the kitchen's owner.

let db: pg.Client;
let adminId: string;
let ownerId: string;
let otherId: string;
let vendorId: string;

const BODY = "SAMPLE contract text that is long enough to be a contract.\n\nMoney\n- 15% commission";

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
  otherId = await createUser(db, "vendor");
  const { rows } = await db.query(
    "insert into public.vendors (owner_id, business_name, base_city, phone) values ($1, 'SAMPLE Contract Kitchen', 'surrey', '+16045550100') returning id",
    [ownerId],
  );
  vendorId = rows[0].id;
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
const codeAs = async (who: string, sql: string, params: unknown[] = []) => {
  await actAs(db, { userId: who });
  try {
    return await errorCode(db, sql, params);
  } finally {
    await reset();
  }
};
const save = (body = BODY, id: string | null = null) =>
  as(adminId, "select public.save_kitchen_contract($1, 'SAMPLE agreement', $2, $3) as id", [
    vendorId,
    body,
    id,
  ]);
const readAs = (who: string) =>
  as(who, "select status, version from public.kitchen_contracts order by version");

describe("kitchen contracts", () => {
  it("are drafted and changed by admins, and the kitchen sees them only once sent", async () => {
    const [{ id }] = await save();
    await save(BODY + "\n- changed", id);
    expect(await readAs(adminId)).toEqual([{ status: "draft", version: 1 }]);
    expect(await readAs(ownerId)).toEqual([]);
    // One contract in progress per kitchen.
    expect(await codeAs(adminId, "select public.save_kitchen_contract($1, 'T', $2)", [vendorId, BODY])).toBe(
      "23505",
    );
    // Kitchens can't write or send.
    expect(await codeAs(ownerId, "select public.save_kitchen_contract($1, 'T', $2)", [vendorId, BODY])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await codeAs(ownerId, "select public.send_kitchen_contract($1)", [id])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await codeAs(ownerId, "update public.kitchen_contracts set body = 'x'")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );

    expect(await as(adminId, "select public.send_kitchen_contract($1) as owner", [id])).toEqual([
      { owner: ownerId },
    ]);
    expect(await readAs(ownerId)).toEqual([{ status: "sent", version: 1 }]);
    expect(await readAs(otherId)).toEqual([]);
    // Sent text can't change.
    expect(
      await codeAs(adminId, "select public.save_kitchen_contract($1, 'T', $2, $3)", [vendorId, BODY, id]),
    ).toBe("P0002");
    const audit = await db.query(
      "select action from public.audit_log where target_id = $1 order by created_at",
      [id],
    );
    // Every entry has the same time inside the test's transaction, so compare them sorted.
    expect(audit.rows.map((r) => r.action).sort()).toEqual([
      "save_kitchen_contract",
      "save_kitchen_contract",
      "send_kitchen_contract",
    ]);
  });

  it("are signed by the owner only, with their typed name, and stay signed", async () => {
    const [{ id }] = await save();
    await as(adminId, "select public.send_kitchen_contract($1)", [id]);
    expect(await codeAs(otherId, "select public.sign_kitchen_contract($1, 'Someone Else')", [id])).toBe(
      "P0002",
    );
    expect(await codeAs(ownerId, "select public.sign_kitchen_contract($1, ' ')", [id])).toBe("22023");
    await as(ownerId, "select public.sign_kitchen_contract($1, ' Asha Rao ')", [id]);
    expect(
      await as(ownerId, "select status, signed_name, signed_by from public.kitchen_contracts where id = $1", [
        id,
      ]),
    ).toEqual([{ status: "signed", signed_name: "Asha Rao", signed_by: ownerId }]);
    expect(await codeAs(ownerId, "select public.sign_kitchen_contract($1, 'Again')", [id])).toBe("P0002");
    expect(await codeAs(adminId, "select public.withdraw_kitchen_contract($1)", [id])).toBe("P0002");
    // A new version can be written after signing.
    const [{ id: next }] = await save();
    expect(next).toBeTruthy();
    expect(await readAs(adminId)).toEqual([
      { status: "signed", version: 1 },
      { status: "draft", version: 2 },
    ]);
  });

  it("can be withdrawn while waiting, so a corrected version can be sent", async () => {
    const [{ id }] = await save();
    await as(adminId, "select public.send_kitchen_contract($1)", [id]);
    await as(adminId, "select public.withdraw_kitchen_contract($1)", [id]);
    expect(await codeAs(ownerId, "select public.sign_kitchen_contract($1, 'Asha Rao')", [id])).toBe("P0002");
    await save();
    expect(await readAs(adminId)).toEqual([
      { status: "withdrawn", version: 1 },
      { status: "draft", version: 2 },
    ]);
    // The owner still sees the withdrawn copy they were sent, never the new draft.
    expect(await readAs(ownerId)).toEqual([{ status: "withdrawn", version: 1 }]);
  });

  it("are closed to anon", async () => {
    await actAs(db, "anon");
    expect(await errorCode(db, "select id from public.kitchen_contracts")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select public.sign_kitchen_contract(gen_random_uuid(), 'x')")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await reset();
  });
});
