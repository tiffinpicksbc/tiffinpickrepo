import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Tiffin Picks credit (founder, 2026-12-23): a waitlist welcome credit and thank-you credits for meals delivered.
// A credit comes off the food and out of our commission, so the kitchen earns the same; it is only used where our
// commission covers it.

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
const order = (id: string) =>
  one(
    "select subtotal_cents, delivery_fee_cents, total_cents, commission_cents, credit_cents from public.orders where id = $1",
    [id],
  );
const joinWaitlist = () =>
  db.query(
    "insert into public.waitlist_students (email, city) select email, 'surrey' from auth.users where id = $1",
    [customerId],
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
       values ($1, 'Credit Kitchen', 'surrey', '+16045550166', 'approved', now(), current_date + 90, true, 250,
         'acct_test_credit')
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

describe("waitlist welcome credit", () => {
  it("comes off the first plan and out of our commission; the kitchen earns the same", async () => {
    await joinWaitlist();
    expect(
      await as(customerId, async () => (await one("select public.my_credit_for_plan($1) as c", [planId])).c),
    ).toBe(1000);
    const id = await place();
    // Food $120, delivery 5 x $2.50, credit $10. Commission 15% = $18, less the $10 credit.
    expect(await order(id)).toEqual({
      subtotal_cents: 12000,
      delivery_fee_cents: 1250,
      total_cents: 12250,
      commission_cents: 800,
      credit_cents: 1000,
    });
    const o = await order(id);
    expect(o.total_cents - o.commission_cents).toBe(12000 + 1250 - 1800);
    const credits = await as(
      customerId,
      async () => (await db.query("select kind, used_on from public.my_credits()")).rows,
    );
    expect(credits).toEqual([{ kind: "launch", used_on: expect.stringMatching(/^TP-/) }]);
  });

  it("once the offer ends, no new credits are given but credits already given still work", async () => {
    await joinWaitlist();
    await as(customerId, () => db.query("select public.my_credits()"));
    await db.query("update public.platform_settings set launch_credit_cents = 0 where id");
    expect((await order(await place())).credit_cents).toBe(1000);
    const other = await createUser(db);
    await db.query(
      "insert into public.waitlist_students (email, city) select email, 'surrey' from auth.users where id = $1",
      [other],
    );
    expect(
      (await as(other, async () => (await db.query("select id from public.my_credits()")).rows)).length,
    ).toBe(0);
  });

  it("is for every new customer, signed up or not (founder, 2026-12-24: no waitlist), and only once", async () => {
    const first = await place();
    expect((await order(first)).credit_cents).toBe(1000);
    // A checkout that was never paid gives it back.
    await db.query("update public.orders set status = 'cancelled' where id = $1", [first]);
    const second = await place();
    expect((await order(second)).credit_cents).toBe(1000);
    await db.query("update public.orders set status = 'active', paid_at = now() where id = $1", [second]);
    expect((await order(await place())).credit_cents).toBe(0);
    expect(
      (
        await one("select count(*)::int as n from public.customer_credits where customer_id = $1", [
          customerId,
        ])
      ).n,
    ).toBe(1);
  });

  it("comes back if the order is never paid or the kitchen declines it", async () => {
    await joinWaitlist();
    const first = await place();
    expect((await order(await place())).credit_cents).toBe(0); // already in use by the unpaid checkout
    await db.query("update public.orders set status = 'cancelled' where id = $1", [first]); // checkout expired
    expect((await order(await place())).credit_cents).toBe(1000);
  });

  it("isn't used on small plans or where our commission wouldn't cover it", async () => {
    await joinWaitlist();
    expect((await order(await place(await addPlan(6000)))).credit_cents).toBe(0); // under the $100 minimum
    await db.query("update public.vendors set commission_bps = 500 where id = $1", [kitchenId]); // 5% of $120 = $6
    expect((await order(await place())).credit_cents).toBe(0);
  });
});

describe("thank-you credits", () => {
  it("are earned for every amount of food delivered", async () => {
    await db.query("update public.platform_settings set credit_every_cents = 10000 where id");
    const id = await place();
    await db.query("update public.orders set status = 'active', paid_at = now() where id = $1", [id]);
    const deliveries = (
      await db.query("select id from public.deliveries where order_id = $1 order by deliver_on", [id])
    ).rows;
    // $24 of food per meal: the fifth delivered meal passes $100.
    for (const d of deliveries.slice(0, 4))
      await db.query("update public.deliveries set status = 'delivered' where id = $1", [d.id]);
    expect(
      (
        await one(
          "select count(*)::int as n from public.customer_credits where kind = 'spend' and customer_id = $1",
          [customerId],
        )
      ).n,
    ).toBe(0);
    await db.query("update public.deliveries set status = 'delivered' where id = $1", [deliveries[4].id]);
    expect(
      await one(
        "select kind, amount_cents, min_order_cents from public.customer_credits where kind = 'spend' and customer_id = $1",
        [customerId],
      ),
    ).toEqual({ kind: "spend", amount_cents: 1000, min_order_cents: 10000 });
  });
});

describe("credit rules", () => {
  it("are public to read and changed by admins only, audited", async () => {
    await actAs(db, "anon");
    expect((await one("select launch_credit_cents from public.credit_rules()")).launch_credit_cents).toBe(
      1000,
    );
    await db.query("reset role");
    await as(adminId, () => db.query("select public.set_credit_rules(500, 1000, 20000, 5000, 30)"));
    expect(await one("select launch_credit_cents, credit_days from public.platform_settings")).toEqual({
      launch_credit_cents: 500,
      credit_days: 30,
    });
    expect(
      (await one("select count(*)::int as n from public.audit_log where action = 'set_credit_rules'")).n,
    ).toBe(1);
    await actAs(db, { userId: customerId });
    expect(await errorCode(db, "select public.set_credit_rules(5000, 5000, 0, 0, 30)")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(
      await errorCode(
        db,
        "insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at) values ($1, 'launch', 5000, 0, now() + interval '1 day')",
        [customerId],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
  });
});

describe("referrals", () => {
  const codeOf = async (userId: string) =>
    (await as(userId, () => one("select code, joined, rewarded from public.my_referrals()"))) as {
      code: string;
      joined: number;
      rewarded: number;
    };
  const emailOf = async (userId: string) =>
    (await one("select email from auth.users where id = $1", [userId])).email;
  const record = async (code: string, email: string) =>
    (await one("select public.record_referral($1, $2) as ok", [code, email])).ok as boolean;
  const referralCredits = async (userId: string) =>
    (
      await db.query(
        "select amount_cents from public.customer_credits where kind = 'referral' and customer_id = $1",
        [userId],
      )
    ).rows;
  const deliverFirstMeal = async (plan = planId) => {
    const id = await place(plan);
    await db.query("update public.orders set status = 'active', paid_at = now() where id = $1", [id]);
    const [first, second] = (
      await db.query("select id from public.deliveries where order_id = $1 order by deliver_on", [id])
    ).rows;
    await db.query("update public.deliveries set status = 'delivered' where id = $1", [first.id]);
    await db.query("update public.deliveries set status = 'delivered' where id = $1", [second.id]);
  };

  it("give each customer one code, and record friends who join through it, once", async () => {
    const referrerId = await createUser(db);
    const { code, joined } = await codeOf(referrerId);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(joined).toBe(0);
    expect((await codeOf(referrerId)).code).toBe(code);

    const friend = await emailOf(customerId);
    expect(await record(code.toLowerCase(), friend.toUpperCase())).toBe(true);
    expect(await record(code, friend)).toBe(false); // already referred
    expect(await record("ZZZZZZZZ", "someone@test.invalid")).toBe(false); // unknown code
    expect(await record(code, await emailOf(referrerId))).toBe(false); // inviting yourself
    expect(await codeOf(referrerId)).toMatchObject({ joined: 1, rewarded: 0 });
    // Only the server records referrals; the referrer can't read who joined.
    expect(await as(referrerId, () => errorCode(db, "select public.record_referral('X', 'y')"))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    expect(await as(referrerId, async () => (await db.query("select * from public.referrals")).rows)).toEqual(
      [],
    );
  });

  it("give the referrer their credit once the friend's first plan meal is delivered", async () => {
    const referrerId = await createUser(db);
    await record((await codeOf(referrerId)).code, await emailOf(customerId));
    await deliverFirstMeal();
    expect(await referralCredits(referrerId)).toEqual([{ amount_cents: 500 }]);
    expect(await codeOf(referrerId)).toMatchObject({ joined: 1, rewarded: 1 });
    // The credit follows the usual rules: the minimum order and the expiry.
    const credit = await one(
      "select min_order_cents, expires_at > now() + interval '59 days' as lasts from public.customer_credits where kind = 'referral'",
    );
    expect(credit).toEqual({ min_order_cents: 10000, lasts: true });
  });

  it("need the friend's plan to be at least the credit minimum; a smaller one leaves the referral open", async () => {
    const referrerId = await createUser(db);
    await record((await codeOf(referrerId)).code, await emailOf(customerId));
    await deliverFirstMeal(await addPlan(6000)); // $60, under the $100 minimum
    expect(await referralCredits(referrerId)).toEqual([]);
    expect((await one("select status from public.referrals")).status).toBe("joined");
    await deliverFirstMeal(); // $120
    expect(await referralCredits(referrerId)).toEqual([{ amount_cents: 500 }]);
  });

  it("count only new customers: an account over a day old or with a paid order is refused", async () => {
    const code = (await codeOf(await createUser(db))).code;
    const old = await createUser(db);
    await db.query("update auth.users set created_at = now() - interval '2 days' where id = $1", [old]);
    expect(await record(code, await emailOf(old))).toBe(false);
    await deliverFirstMeal();
    expect(await record(code, await emailOf(customerId))).toBe(false);
    expect(await record(code, "brand-new-friend@example.com")).toBe(true);
  });

  it("stop at the monthly limit", async () => {
    const referrerId = await createUser(db);
    const code = (await codeOf(referrerId)).code;
    await db.query("update public.platform_settings set referral_monthly_limit = 0 where id");
    await record(code, await emailOf(customerId));
    await deliverFirstMeal();
    expect(await referralCredits(referrerId)).toEqual([]);
    expect((await one("select status from public.referrals")).status).toBe("over_limit");
  });

  it("can be switched off", async () => {
    const referrerId = await createUser(db);
    const code = (await codeOf(referrerId)).code;
    await db.query(
      "update public.platform_settings set referral_monthly_limit = 5, referral_credit_cents = 0 where id",
    );
    await record(code, await emailOf(customerId));
    await deliverFirstMeal();
    expect(await referralCredits(referrerId)).toEqual([]);
    expect((await one("select status from public.referrals")).status).toBe("joined");
  });

  it("rules are public to read and changed by admins only, audited", async () => {
    await actAs(db, "anon");
    expect(
      await one("select referral_credit_cents, referral_monthly_limit from public.credit_rules()"),
    ).toEqual({
      referral_credit_cents: 500,
      referral_monthly_limit: 5,
    });
    await db.query("reset role");
    expect(await as(customerId, () => errorCode(db, "select public.set_referral_rules(1000, 3)"))).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await as(adminId, () => db.query("select public.set_referral_rules(1000, 3)"));
    expect(
      await one(
        "select referral_credit_cents, referral_monthly_limit from public.platform_settings where id",
      ),
    ).toEqual({
      referral_credit_cents: 1000,
      referral_monthly_limit: 3,
    });
    expect(
      (await one("select action from public.audit_log where action = 'set_referral_rules'")).action,
    ).toBe("set_referral_rules");
  });
});
