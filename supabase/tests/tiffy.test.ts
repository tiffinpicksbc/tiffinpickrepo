import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Tiffy's daily free allowance (founder, 2026-12-24: Tiffy must never cost money). The server books every call
// with tiffy_start before asking Workers AI and corrects it with tiffy_finish.

let db: pg.Client;
let adminId: string;
let ownerId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
beforeEach(async () => {
  await db.query("begin");
  await db.query("delete from public.tiffy_usage");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db, "vendor");
});
afterEach(async () => {
  await db.query("rollback");
});

const asServer = () => db.query("set local role service_role");
const start = async (feature: string, estimate: number) =>
  (await db.query("select public.tiffy_start($1, $2) as ok", [feature, estimate])).rows[0].ok as boolean;
const used = async () =>
  Number((await db.query("select coalesce(sum(neurons), 0) as n from public.tiffy_usage")).rows[0].n);

describe("Tiffy's daily limit", () => {
  it("starts on, with 6,000 neurons a day, under the 10,000 free", async () => {
    const { rows } = await db.query("select tiffy_on, tiffy_daily_neurons from public.platform_settings");
    expect(rows[0]).toEqual({ tiffy_on: true, tiffy_daily_neurons: 6000 });
  });

  it("books calls until the next one would pass the limit, then refuses", async () => {
    await db.query("update public.platform_settings set tiffy_daily_neurons = 700 where true");
    await asServer();
    expect(await start("menu_photo", 300)).toBe(true);
    expect(await start("menu_photo", 300)).toBe(true);
    expect(await start("menu_photo", 300)).toBe(false);
    expect(await used()).toBe(600);
    const { rows } = await db.query("select calls from public.tiffy_usage where feature = 'menu_photo'");
    expect(rows[0].calls).toBe(2);
  });

  it("corrects the count with what the model really used, and gives a failed call's estimate back", async () => {
    await asServer();
    await start("menu_photo", 300);
    await db.query("select public.tiffy_finish('menu_photo', 300, 42.5)");
    expect(await used()).toBe(42.5);
    await start("menu_photo", 300);
    await db.query("select public.tiffy_finish('menu_photo', 300, 0)");
    expect(await used()).toBe(42.5);
  });

  it("refuses everything while switched off", async () => {
    await db.query("update public.platform_settings set tiffy_on = false where true");
    await asServer();
    expect(await start("menu_photo", 10)).toBe(false);
    expect(await used()).toBe(0);
  });

  it("refuses silly estimates", async () => {
    await asServer();
    expect(await errorCode(db, "select public.tiffy_start('menu_photo', 0)")).toBe("P0001");
    expect(await errorCode(db, "select public.tiffy_start('menu_photo', 5000)")).toBe("P0001");
  });

  it("only the server books calls; signed-in people can't", async () => {
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.tiffy_start('menu_photo', 10)")).toBe(INSUFFICIENT_PRIVILEGE);
    expect(await errorCode(db, "select public.tiffy_finish('menu_photo', 10, 0)")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });
});

describe("Tiffy settings and usage", () => {
  it("admins switch Tiffy off and change the limit, audited, never above 9,500", async () => {
    await actAs(db, { userId: adminId });
    await db.query("select public.set_tiffy_settings(false, 4000)");
    expect(await errorCode(db, "select public.set_tiffy_settings(true, 9600)")).toBe("P0001");
    await db.query("reset role");
    const { rows } = await db.query("select tiffy_on, tiffy_daily_neurons from public.platform_settings");
    expect(rows[0]).toEqual({ tiffy_on: false, tiffy_daily_neurons: 4000 });
    const audit = await db.query(
      "select count(*)::int as n from public.audit_log where action = 'set_tiffy_settings' and actor_id = $1",
      [adminId],
    );
    expect(audit.rows[0].n).toBe(1);
  });

  it("kitchens can't change the settings or read the usage; admins read it", async () => {
    await asServer();
    await start("menu_photo", 100);
    await db.query("reset role");
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.set_tiffy_settings(false, 0)")).toBe(INSUFFICIENT_PRIVILEGE);
    expect((await db.query("select * from public.tiffy_usage")).rows).toHaveLength(0);
    await db.query("reset role");
    await actAs(db, { userId: adminId });
    expect((await db.query("select * from public.tiffy_usage")).rows).toHaveLength(1);
  });
});

describe("Tiffy's translations", () => {
  it("are kept for the server only: kitchens, admins and visitors can't read or write them", async () => {
    await db.query(
      "insert into public.tiffy_translations (key, lang, translation) values (repeat('a', 64), 'pa', 'ਮੀਨੂ')",
    );
    for (const who of [{ userId: ownerId }, { userId: adminId }, "anon" as const]) {
      await actAs(db, who);
      expect(await errorCode(db, "select * from public.tiffy_translations")).toBe(INSUFFICIENT_PRIVILEGE);
      await db.query("reset role");
    }
  });

  it("accept only Punjabi, Hindi and Gujarati, keyed by a hash", async () => {
    expect(
      await errorCode(
        db,
        "insert into public.tiffy_translations (key, lang, translation) values (repeat('b', 64), 'fr', 'x')",
      ),
    ).toBe("23514");
    expect(
      await errorCode(
        db,
        "insert into public.tiffy_translations (key, lang, translation) values ('nothash', 'pa', 'x')",
      ),
    ).toBe("23514");
  });
});
