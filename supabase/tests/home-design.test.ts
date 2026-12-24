import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// The admin's home page switch (founder, 2026-12-24): original or the new desktop design.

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

const design = async () => (await db.query("select public.home_design() as d")).rows[0].d as string;

describe("home page design", () => {
  it("starts on the new design and anyone can read it", async () => {
    await actAs(db, "anon");
    expect(await design()).toBe("editorial");
  });

  it("admins switch it, and each change is audited", async () => {
    await actAs(db, { userId: adminId });
    await db.query("select public.set_home_design('original')");
    expect(await design()).toBe("original");
    await db.query("reset role");
    const audit = await db.query(
      "select actor_id, metadata from public.audit_log where action = 'set_home_design' order by created_at desc limit 1",
    );
    expect(audit.rows[0]).toMatchObject({
      actor_id: adminId,
      metadata: { from: "editorial", to: "original" },
    });
  });

  it("refuses unknown designs", async () => {
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.set_home_design('purple')")).toBe("P0001");
  });

  it("is refused to customers, kitchens and anon", async () => {
    for (const userId of [customerId, ownerId]) {
      await actAs(db, { userId });
      expect(await errorCode(db, "select public.set_home_design('original')")).toBe(INSUFFICIENT_PRIVILEGE);
      expect(
        await errorCode(db, "update public.platform_settings set home_design = 'original' where id"),
      ).toBe(INSUFFICIENT_PRIVILEGE);
      await db.query("reset role");
    }
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.set_home_design('original')")).toBe(INSUFFICIENT_PRIVILEGE);
  });
});
