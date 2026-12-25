import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Commission by who found the customer (founder, 2026-12-25: "Yes, start with 15% then 10% and 5%"; "$5 welcome
// credit for kitchen customers"). Decided once per customer and kitchen, first come counts.

let db: pg.Client;
let customerId: string;
let ownerId: string;
let adminId: string;
let kitchenId: string;
let planId: string;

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
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}
const START = "(now() at time zone 'America/Vancouver')::date + 3";
const place = (plan = planId) =>
  as(
    customerId,
    async () =>
      (
        await one(
          `select public.place_order($1, 'Asha Test', '+16045550123', 'surrey', '12 Test Ave', '', ${START}) as id`,
          [plan],
        )
      ).id as string,
  );
const addPlan = async (price: number) =>
  (
    await one(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Plan', 'Dal', 5, $2) returning id`,
      [kitchenId, price],
    )
  ).id as string;

beforeEach(async () => {
  await db.query("begin");
  customerId = await createUser(db);
  ownerId = await createUser(db, "vendor");
  adminId = await createUser(db, "admin");
  kitchenId = (
    await one(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status, permit_checked_at,
         permit_expires_on, payouts_enabled, delivery_fee_cents, stripe_account_id)
       values ($1, 'Source Kitchen', 'surrey', '+16045550166', 'approved', now(), current_date + 90, true, 250,
         'acct_test_source')
       returning id`,
      [ownerId],
    )
  ).id;
  await db.query("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
  await db.query(
    "update public.service_cities set orders_open = true, opened_at = now() where city = 'surrey'",
  );
  await db.query(
    "insert into public.vendor_delivery_days select $1, d, '11:30', '13:30' from generate_series(1, 7) d",
    [kitchenId],
  );
  await db.query("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [
    kitchenId,
  ]);
  planId = await addPlan(12000);
});

const rate = (id: string) =>
  one(
    "select commission_bps, commission_cents, credit_cents, customer_source from public.orders where id = $1",
    [id],
  );
const inviteCode = () =>
  as(
    ownerId,
    async () => (await one("select public.my_kitchen_invite_code($1) as c", [kitchenId])).c as string,
  );
const noteLink = async (code: string, who = customerId) =>
  as(who, async () => (await one("select public.note_kitchen_link($1) as ok", [code])).ok as boolean);
const source = () =>
  one("select source, since from public.customer_sources where customer_id = $1 and vendor_id = $2", [
    customerId,
    kitchenId,
  ]);

describe("who found the customer", () => {
  it("a customer who came another way was found by us: 15% in the first months", async () => {
    const id = await place();
    // Food $120: 15% = $18, less the $10 welcome credit.
    expect(await rate(id)).toEqual({
      commission_bps: 1500,
      commission_cents: 800,
      credit_cents: 1000,
      customer_source: "platform",
    });
    expect((await source()).source).toBe("platform");
  });

  it("through the kitchen's own link: 5%, and the welcome credit is $5", async () => {
    const code = await inviteCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await inviteCode()).toBe(code);
    expect(await noteLink(code.toLowerCase())).toBe(true);
    expect(
      await as(customerId, async () => (await one("select public.my_credit_for_plan($1) as c", [planId])).c),
    ).toBe(500);
    const id = await place();
    // 5% of $120 = $6, less the $5 welcome credit.
    expect(await rate(id)).toEqual({
      commission_bps: 500,
      commission_cents: 100,
      credit_cents: 500,
      customer_source: "kitchen",
    });
  });

  it("first come counts: a link opened after an order with the kitchen changes nothing", async () => {
    await place();
    expect(await noteLink(await inviteCode())).toBe(false);
    expect((await source()).source).toBe("platform");
    expect((await rate(await place())).commission_bps).toBe(1500);
  });

  it("the owner can't make themselves their own customer, and unknown codes count for nothing", async () => {
    const code = await inviteCode();
    expect(await noteLink(code, ownerId)).toBe(false);
    expect(await noteLink("ABCDEFGH")).toBe(false);
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.note_kitchen_link('ABCDEFGH')")).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
  });

  it("after the first months a customer we found pays 10%", async () => {
    await place();
    await db.query(
      "update public.customer_sources set since = now() - interval '2 months 1 day' where customer_id = $1",
      [customerId],
    );
    expect((await rate(await place())).commission_bps).toBe(1000);
  });

  it("a kitchen with its own rate pays it in the first months, and never more than it later", async () => {
    await db.query("update public.vendors set commission_bps = 1200 where id = $1", [kitchenId]);
    expect((await rate(await place())).commission_bps).toBe(1200);
    await db.query(
      "update public.customer_sources set since = now() - interval '3 months' where customer_id = $1",
      [customerId],
    );
    expect((await rate(await place())).commission_bps).toBe(1000);
    await db.query("update public.vendors set commission_bps = 300 where id = $1", [kitchenId]);
    expect((await rate(await place())).commission_bps).toBe(300);
  });

  it("the settings decide the numbers", async () => {
    await db.query("update public.platform_settings set own_customer_commission_bps = 700 where id");
    await noteLink(await inviteCode());
    expect((await rate(await place())).commission_bps).toBe(700);
  });

  it("the customer, the kitchen's owner and admins read it; another kitchen doesn't", async () => {
    await place();
    const count = (who: string) =>
      as(
        who,
        async () =>
          (await db.query("select * from public.customer_sources where vendor_id = $1", [kitchenId]))
            .rowCount,
      );
    expect(await count(customerId)).toBe(1);
    expect(await count(ownerId)).toBe(1);
    expect(await count(adminId)).toBe(1);
    expect(await count(await createUser(db, "vendor"))).toBe(0);
  });

  it("anyone can follow a kitchen's link to its page", async () => {
    const code = await inviteCode();
    await actAs(db, "anon");
    const row = await one("select * from public.kitchen_invite($1)", [code]);
    await db.query("reset role");
    expect(row).toMatchObject({ business_name: "Source Kitchen", listed: true, link_days: 30 });
  });
});

describe("I already knew this customer", () => {
  it("the kitchen asks within 14 days, the customer says yes, and later orders pay 5%", async () => {
    const first = await place();
    expect(
      await as(ownerId, async () => (await one("select public.claim_own_customer($1) as c", [first])).c),
    ).toBe(customerId);
    // Once only.
    expect(await as(ownerId, () => errorCode(db, "select public.claim_own_customer($1)", [first]))).toBe(
      "P0002",
    );
    const claims = await as(
      customerId,
      async () => (await db.query("select * from public.my_kitchen_claims()")).rows,
    );
    expect(claims).toEqual([
      expect.objectContaining({ vendor_id: kitchenId, business_name: "Source Kitchen" }),
    ]);
    await as(customerId, () => db.query("select public.answer_kitchen_claim($1, true)", [kitchenId]));
    expect((await source()).source).toBe("kitchen");
    // The order already placed keeps its rate; the next one pays 5%.
    expect((await rate(first)).commission_bps).toBe(1500);
    expect((await rate(await place())).commission_bps).toBe(500);
    expect(
      await as(customerId, () => errorCode(db, "select public.answer_kitchen_claim($1, false)", [kitchenId])),
    ).toBe("P0002");
  });

  it("the customer can say no", async () => {
    const first = await place();
    await as(ownerId, () => db.query("select public.claim_own_customer($1)", [first]));
    await as(customerId, () => db.query("select public.answer_kitchen_claim($1, false)", [kitchenId]));
    expect((await source()).source).toBe("platform");
    expect((await rate(await place())).commission_bps).toBe(1500);
  });

  it("is too late after 14 days, and only the kitchen's owner can ask", async () => {
    const first = await place();
    expect(
      await as(await createUser(db, "vendor"), () =>
        errorCode(db, "select public.claim_own_customer($1)", [first]),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query(
      "update public.customer_sources set since = now() - interval '15 days' where customer_id = $1",
      [customerId],
    );
    expect(await as(ownerId, () => errorCode(db, "select public.claim_own_customer($1)", [first]))).toBe(
      "P0002",
    );
  });
});

describe("thank-you credits", () => {
  const deliverAll = async (id: string) => {
    await db.query("update public.orders set status = 'active', paid_at = now() where id = $1", [id]);
    await db.query(
      "update public.deliveries set status = 'delivered', delivered_at = now() where order_id = $1",
      [id],
    );
  };
  const spendCredits = async () =>
    Number(
      (
        await one(
          "select count(*) as n from public.customer_credits where customer_id = $1 and kind = 'spend'",
          [customerId],
        )
      ).n,
    );

  it("come from food on orders where we found the customer, not the kitchen's own", async () => {
    const big = await addPlan(40000);
    await noteLink(await inviteCode());
    await deliverAll(await place(big));
    expect(await spendCredits()).toBe(0);
  });

  it("still come for customers we found", async () => {
    const big = await addPlan(40000);
    await deliverAll(await place(big));
    expect(await spendCredits()).toBe(1);
  });
});
