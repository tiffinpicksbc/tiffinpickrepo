import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Browsing live kitchens (Phase 2, milestone 3): what anyone can see, and only for listed kitchens.

let db: pg.Client;
let kitchenId: string;
let slug: string;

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
const listedSlugs = async () =>
  (await db.query("select slug from public.live_kitchens()")).rows.map((r) => r.slug);

/** A kitchen with everything needed to be listed. */
beforeEach(async () => {
  await db.query("begin");
  const ownerId = await createUser(db, "vendor");
  ({ id: kitchenId, slug } = await one(
    `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
       permit_expires_on, payouts_enabled, about, delivery_fee_cents)
     values ($1, 'Browse Test Kitchen!', 'surrey', '+16045550155', 'approved', now(), current_date + 30, true,
       'Home food.', 250)
     returning id, slug`,
    [ownerId],
  ));
  await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey'), ($1, 'delta')", [
    kitchenId,
  ]);
  await db.query("insert into public.vendor_delivery_days values ($1, 2, '11:30', '13:30')", [kitchenId]);
  await db.query(
    `insert into public.menu_items (vendor_id, name, diets, allergens_contains, allergens_may_contain)
     values ($1, 'Dal', '{veg}', '{milk}', '{}'), ($1, 'Curry', '{non_veg}', '{}', '{milk,sesame}')`,
    [kitchenId],
  );
  await db.query(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'trial', 'Try', 'Dal, rotis', 1, 1300), ($1, 'weekly', 'Week', 'Dal, rotis', 5, 6000)`,
    [kitchenId],
  );
});

describe("kitchen addresses", () => {
  it("are made from the name once, and kept unique", async () => {
    expect(slug).toMatch(/^browse-test-kitchen(-\d+)?$/);
    const ownerId = await createUser(db, "vendor");
    const twin = await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone) values ($1, 'Browse Test Kitchen!',
       'surrey', '+16045550156') returning slug`,
      [ownerId],
    );
    expect(twin.slug).not.toBe(slug);
    expect(twin.slug).toMatch(/^browse-test-kitchen-\d+$/);
  });

  it("never take the compare page's address, or end in a dash", async () => {
    expect((await one("select public.slugify('Compare') as s")).s).toBe("compare-kitchen");
    expect((await one("select public.slugify('  ¡Ñana''s Tiffin!! ') as s")).s).toBe("ana-s-tiffin");
    expect((await one("select public.slugify('!!!') as s")).s).toBe("kitchen");
    expect((await one("select public.slugify($1) as s", ["a".repeat(49) + " b"])).s).toBe("a".repeat(49));
  });

  it("cannot be changed by the owner", async () => {
    const { owner_id } = await one("select owner_id from public.vendors where id = $1", [kitchenId]);
    await actAs(db, { userId: owner_id });
    expect(await errorCode(db, "update public.vendors set slug = 'mine' where id = $1", [kitchenId])).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });
});

describe("listed kitchens", () => {
  it("are readable by anyone through the browse functions, with public fields only", async () => {
    await actAs(db, "anon");
    const row = (await db.query("select * from public.live_kitchens() where slug = $1", [slug])).rows[0];
    expect(row).toMatchObject({
      business_name: "Browse Test Kitchen!",
      cities: ["surrey", "delta"],
      weekdays: [2],
      diets: ["non_veg", "veg"],
      allergens_contains: ["milk"],
      allergens_may_contain: ["sesame"],
      trial_price_cents: 1300,
      lowest_per_meal_cents: 1200,
      delivery_fee_cents: 250,
    });
    const page = (await one("select public.live_kitchen($1) as k", [slug])).k;
    expect(page.plans.map((p: { name: string }) => p.name)).toEqual(["Try", "Week"]);
    expect(page.days).toEqual([{ weekday: 2, start: "11:30", end: "13:30" }]);
    const text = JSON.stringify({ row, page });
    for (const secret of ["+16045550155", "owner_id", "stripe", "phone", "commission"]) {
      expect(text).not.toContain(secret);
    }
    // Tables themselves stay closed to anon.
    expect(await errorCode(db, "select id from public.plans")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("show the meal styles the kitchen picked and its protein estimate (founder, 2026-12-24)", async () => {
    const { owner_id: ownerId } = await one("select owner_id from public.vendors where id = $1", [kitchenId]);
    await actAs(db, { userId: ownerId });
    await db.query(
      "update public.plans set styles = '{high_protein,balanced}', protein_grams = 38 where name = 'Week'",
    );
    await db.query("update public.plans set styles = '{indian}' where name = 'Try'");
    expect(await errorCode(db, "update public.plans set styles = '{keto}' where name = 'Try'")).toBe("23514");
    expect(await errorCode(db, "update public.plans set protein_grams = 0 where name = 'Try'")).toBe("23514");
    await actAs(db, "anon");
    const row = (await db.query("select styles from public.live_kitchens() where slug = $1", [slug])).rows[0];
    expect(row.styles).toEqual(["balanced", "high_protein", "indian"]);
    const page = (await one("select public.live_kitchen($1) as k", [slug])).k;
    expect(
      page.plans.map((p: { styles: string[]; protein_grams: number | null }) => [p.styles, p.protein_grams]),
    ).toEqual([
      [["indian"], null],
      [["high_protein", "balanced"], 38],
    ]);
  });

  it("show the coming menu only on days the kitchen delivers and is open", async () => {
    const { id: dish } = await one("select id from public.menu_items where vendor_id = $1 limit 1", [
      kitchenId,
    ]);
    // The next 14 days: the kitchen delivers on Tuesdays only, and closes on the first of them.
    const days = (
      await db.query(
        `select d::date::text as day, extract(isodow from d)::int as dow
         from generate_series((now() at time zone 'America/Vancouver')::date, (now() at time zone 'America/Vancouver')::date + 13, interval '1 day') d`,
      )
    ).rows as { day: string; dow: number }[];
    for (const d of days) {
      await db.query("insert into public.vendor_menu_days values ($1, $2, $3)", [kitchenId, d.day, dish]);
    }
    const tuesdays = days.filter((d) => d.dow === 2).map((d) => d.day);
    await db.query("insert into public.vendor_closed_dates (vendor_id, closed_on) values ($1, $2)", [
      kitchenId,
      tuesdays[0],
    ]);
    const page = (await one("select public.live_kitchen($1) as k", [slug])).k;
    expect(page.menu.map((m: { date: string }) => m.date)).toEqual(tuesdays.slice(1));
  });

  it("hide paused or removed plans and removed dishes", async () => {
    await db.query("update public.plans set active = false where name = 'Try'");
    await db.query("update public.menu_items set deleted_at = now() where name = 'Curry'");
    const row = (await db.query("select * from public.live_kitchens() where slug = $1", [slug])).rows[0];
    expect(row).toMatchObject({ trial_price_cents: null, diets: ["veg"], allergens_may_contain: [] });
    const page = (await one("select public.live_kitchen($1) as k", [slug])).k;
    expect(page.plans).toHaveLength(1);
    expect(page.dishes).toHaveLength(1);
  });

  for (const [why, change] of [
    ["not approved", "update public.vendors set status = 'suspended' where id = $1"],
    ["permit expired", "update public.vendors set permit_expires_on = current_date - 1 where id = $1"],
    ["payouts off", "update public.vendors set payouts_enabled = false where id = $1"],
    ["removed", "update public.vendors set deleted_at = now() where id = $1"],
    ["no active plan", "update public.plans set active = false where vendor_id = $1"],
    ["no dishes", "update public.menu_items set deleted_at = now() where vendor_id = $1"],
    ["no delivery city", "delete from public.vendor_zones where vendor_id = $1"],
    ["no delivery day", "delete from public.vendor_delivery_days where vendor_id = $1"],
  ] as const) {
    it(`are hidden when ${why}`, async () => {
      expect(await listedSlugs()).toContain(slug);
      await db.query(change, [kitchenId]);
      expect(await listedSlugs()).not.toContain(slug);
      expect((await one("select public.live_kitchen($1) as k", [slug])).k).toBeNull();
    });
  }
});
