import type pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, connect, createUser, errorCode, INSUFFICIENT_PRIVILEGE } from "./helpers";

// Kitchen sign-up, documents and admin review (Phase 2, milestone 1b).

let db: pg.Client;
let adminId: string;
let ownerId: string;
let otherId: string;
let customerId: string;

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});
beforeEach(async () => {
  await db.query("begin");
  adminId = await createUser(db, "admin");
  ownerId = await createUser(db);
  otherId = await createUser(db);
  customerId = await createUser(db);
});
afterEach(async () => {
  await db.query("rollback");
});

const one = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows[0];
const all = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
const RAISED = "P0001";

/** Acts as a user, runs fn, then returns to the superuser. */
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await actAs(db, { userId });
  try {
    return await fn();
  } finally {
    await db.query("reset role");
  }
}

const createKitchen = (userId: string, name = "Test Kitchen") =>
  as(
    userId,
    async () =>
      (await one("select public.create_my_kitchen($1, 'surrey', '+16045550111') as id", [name])).id as string,
  );

async function addDoc(vendorId: string, kind: "health_permit" | "foodsafe", expires: string | null = null) {
  return (
    await one(
      `insert into public.vendor_documents (vendor_id, kind, storage_path, file_name, expires_on)
       values ($1::uuid, $2, $1::text || '/' || gen_random_uuid() || '.pdf', 'doc.pdf', $3) returning id`,
      [vendorId, kind, expires],
    )
  ).id as string;
}

/** A kitchen with agreement, both documents and a submission, as a real owner would leave it. */
async function submittedKitchen() {
  const id = await createKitchen(ownerId);
  await as(ownerId, async () => {
    await db.query("select public.accept_vendor_agreement('draft-2026-12')");
    await addDoc(id, "health_permit", "2027-12-31");
    await addDoc(id, "foodsafe");
    await db.query("select public.submit_my_kitchen()");
  });
  return id;
}

describe("creating a kitchen", () => {
  it("makes the account a vendor, as a draft with default terms", async () => {
    const id = await createKitchen(ownerId);
    expect(await one("select role from public.profiles where id = $1", [ownerId])).toEqual({
      role: "vendor",
    });
    expect(
      await one("select status, commission_bps, permit_checked_at from public.vendors where id = $1", [id]),
    ).toEqual({
      status: "draft",
      commission_bps: null,
      permit_checked_at: null,
    });
  });

  it("allows one kitchen per account, and none for admins or anon", async () => {
    await createKitchen(ownerId);
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.create_my_kitchen('Second', 'surrey', '+16045550112')")).toBe(
      "23505",
    );
    await db.query("reset role");
    await actAs(db, { userId: adminId });
    expect(await errorCode(db, "select public.create_my_kitchen('Admin', 'surrey', '+16045550113')")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
    await db.query("reset role");
    await actAs(db, "anon");
    expect(await errorCode(db, "select public.create_my_kitchen('Bot', 'surrey', '+16045550114')")).toBe(
      INSUFFICIENT_PRIVILEGE,
    );
  });

  it("checks the city and phone", async () => {
    await actAs(db, { userId: ownerId });
    expect(
      await errorCode(db, "select public.create_my_kitchen('X Kitchen', 'seattle', '+16045550111')"),
    ).toBe("23503");
    expect(await errorCode(db, "select public.create_my_kitchen('X Kitchen', 'surrey', '604')")).toBe(
      "23514",
    );
  });
});

describe("owners", () => {
  it("edit their profile but not their status, permit check or terms", async () => {
    const id = await createKitchen(ownerId);
    await actAs(db, { userId: ownerId });
    const updated = await db.query("update public.vendors set about = 'Punjabi home food' where id = $1", [
      id,
    ]);
    expect(updated.rowCount).toBe(1);
    for (const column of [
      "status = 'approved'",
      "permit_checked_at = now()",
      "payouts_enabled = true",
      "commission_bps = 0",
    ]) {
      expect(await errorCode(db, `update public.vendors set ${column} where id = $1`, [id]), column).toBe(
        INSUFFICIENT_PRIVILEGE,
      );
    }
  });

  it("cannot see or edit another kitchen", async () => {
    await createKitchen(ownerId);
    const other = await createKitchen(otherId, "Other Kitchen");
    await actAs(db, { userId: ownerId });
    expect(await all("select id from public.vendors where id = $1", [other])).toEqual([]);
    expect((await db.query("update public.vendors set about = 'x' where id = $1", [other])).rowCount).toBe(0);
  });
});

describe("documents", () => {
  it("are added by the owner as pending, in their own folder only", async () => {
    const id = await createKitchen(ownerId);
    const other = await createKitchen(otherId, "Other Kitchen");
    await actAs(db, { userId: ownerId });
    await addDoc(id, "health_permit", "2027-06-30");
    expect(
      await errorCode(
        db,
        `insert into public.vendor_documents (vendor_id, kind, storage_path, file_name)
                                values ($1::uuid, 'foodsafe', $1::text || '/a.pdf', 'a.pdf')`,
        [other],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    expect(
      await errorCode(
        db,
        `insert into public.vendor_documents (vendor_id, kind, storage_path, file_name)
                                values ($1::uuid, 'foodsafe', $2::text || '/a.pdf', 'a.pdf')`,
        [id, other],
      ),
    ).toBe("23514");
    expect(
      await errorCode(
        db,
        `insert into public.vendor_documents (vendor_id, kind, storage_path, file_name, status)
                                values ($1::uuid, 'foodsafe', $1::text || '/b.pdf', 'b.pdf', 'accepted')`,
        [id],
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("can be removed by the owner until accepted, and only admins can accept them", async () => {
    const id = await createKitchen(ownerId);
    const pending = await addDoc(id, "foodsafe");
    const accepted = await addDoc(id, "health_permit", "2027-06-30");
    await db.query("update public.vendor_documents set status = 'accepted' where id = $1", [accepted]);
    await actAs(db, { userId: ownerId });
    // No owner update policy: the row is simply not touched.
    expect(
      (await db.query("update public.vendor_documents set status = 'accepted' where id = $1", [pending]))
        .rowCount,
    ).toBe(0);
    expect((await db.query("delete from public.vendor_documents where id = $1", [accepted])).rowCount).toBe(
      0,
    );
    expect((await db.query("delete from public.vendor_documents where id = $1", [pending])).rowCount).toBe(1);
  });

  it("are private to their kitchen and admins", async () => {
    const id = await createKitchen(ownerId);
    await createKitchen(otherId, "Other Kitchen");
    await addDoc(id, "foodsafe");
    expect(await as(otherId, () => all("select id from public.vendor_documents"))).toEqual([]);
    expect(await as(customerId, () => all("select id from public.vendor_documents"))).toEqual([]);
    expect(
      await as(adminId, () => all("select id from public.vendor_documents where vendor_id = $1", [id])),
    ).toHaveLength(1);
    await actAs(db, "anon");
    expect(await errorCode(db, "select * from public.vendor_documents")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("files can be uploaded only into the owner's folder and read by the owner and admins", async () => {
    const id = await createKitchen(ownerId);
    const other = await createKitchen(otherId, "Other Kitchen");
    const put = (folder: string) =>
      errorCode(
        db,
        "insert into storage.objects (bucket_id, name, owner_id) values ('vendor-documents', $1, $2)",
        [`${folder}/permit.pdf`, ownerId],
      );
    await actAs(db, { userId: ownerId });
    expect(await put(id)).toBeNull();
    expect(await put(other)).toBe(INSUFFICIENT_PRIVILEGE);
    await db.query("reset role");
    // Scoped to this test's two kitchens: other runs may have left files in the bucket.
    const files = `select name from storage.objects where bucket_id = 'vendor-documents'
                   and (name like '${id}/%' or name like '${other}/%')`;
    expect(await as(ownerId, () => all(files))).toEqual([{ name: `${id}/permit.pdf` }]);
    expect(await as(otherId, () => all(files))).toEqual([]);
    expect(await as(adminId, () => all(files))).toEqual([{ name: `${id}/permit.pdf` }]);
  });
});

describe("submitting for review", () => {
  it("needs the agreement and both documents", async () => {
    const id = await createKitchen(ownerId);
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.submit_my_kitchen()")).toBe(RAISED);
    await db.query("select public.accept_vendor_agreement('draft-2026-12')");
    await addDoc(id, "health_permit", "2027-12-31");
    expect(await errorCode(db, "select public.submit_my_kitchen()")).toBe(RAISED);
    await addDoc(id, "foodsafe");
    expect(await errorCode(db, "select public.submit_my_kitchen()")).toBeNull();
    await db.query("reset role");
    expect(
      await one(
        "select status, agreement_version, submitted_at is not null as submitted from public.vendors where id = $1",
        [id],
      ),
    ).toEqual({
      status: "submitted",
      agreement_version: "draft-2026-12",
      submitted: true,
    });
  });
});

describe("admin review", () => {
  const review = (id: string, decision: string) =>
    errorCode(db, "select public.review_kitchen($1, $2, 'note')", [id, decision]);

  it("is for admins only", async () => {
    const id = await submittedKitchen();
    await actAs(db, { userId: ownerId });
    expect(await review(id, "approved")).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("approves only with an accepted, unexpired permit and FOODSAFE, then records the permit check", async () => {
    const id = await submittedKitchen();
    await actAs(db, { userId: adminId });
    expect(await review(id, "approved")).toBe(RAISED);
    await db.query(
      "update public.vendor_documents set status = 'accepted', reviewed_by = $1, reviewed_at = now() where vendor_id = $2",
      [adminId, id],
    );
    expect(await review(id, "approved")).toBeNull();
    await db.query("reset role");
    expect(
      await one(
        "select status, permit_checked_by, permit_expires_on::text, payouts_enabled, public.vendor_is_live(v) as live from public.vendors v where id = $1",
        [id],
      ),
    ).toEqual({
      status: "approved",
      permit_checked_by: adminId,
      permit_expires_on: "2027-12-31",
      payouts_enabled: false,
      live: false,
    });
    expect(
      await one(
        "select count(*)::int as n from public.audit_log where target_id = $1 and action = 'review_kitchen'",
        [id],
      ),
    ).toEqual({ n: 1 });

    // Live only once Stripe payouts are on (set by the server from Stripe webhooks).
    await db.query("update public.vendors set payouts_enabled = true where id = $1", [id]);
    expect(
      await one("select public.vendor_is_live(v) as live from public.vendors v where id = $1", [id]),
    ).toEqual({ live: true });
  });

  it("records the first approval once, so a suspension and re-approval keep the new-kitchen period", async () => {
    const id = await submittedKitchen();
    await db.query("update public.vendor_documents set status = 'accepted' where vendor_id = $1", [id]);
    await actAs(db, { userId: adminId });
    expect(await review(id, "approved")).toBeNull();
    await db.query("reset role");
    const first = (await one("select first_approved_at from public.vendors where id = $1", [id]))
      .first_approved_at;
    expect(first).not.toBeNull();
    await db.query(
      "update public.vendors set first_approved_at = first_approved_at - interval '10 days' where id = $1",
      [id],
    );
    await actAs(db, { userId: adminId });
    expect(await review(id, "suspended")).toBeNull();
    expect(await review(id, "approved")).toBeNull();
    await db.query("reset role");
    const after = (await one("select first_approved_at from public.vendors where id = $1", [id]))
      .first_approved_at;
    expect(after.getTime()).toBe(first.getTime() - 10 * 86400000);
  });

  it("refuses an expired permit", async () => {
    const id = await submittedKitchen();
    await db.query("update public.vendor_documents set status = 'accepted' where vendor_id = $1", [id]);
    await db.query(
      "update public.vendor_documents set expires_on = '2020-01-01' where vendor_id = $1 and kind = 'health_permit'",
      [id],
    );
    await actAs(db, { userId: adminId });
    expect(await review(id, "approved")).toBe(RAISED);
  });

  it("can reject, suspend and remove; removing hides the kitchen from its owner's edits", async () => {
    const id = await submittedKitchen();
    await actAs(db, { userId: adminId });
    expect(await review(id, "rejected")).toBeNull();
    expect(await review(id, "suspended")).toBeNull();
    expect(await review(id, "removed")).toBeNull();
    expect(await review(id, "draft")).toBe(RAISED);
    await db.query("reset role");
    expect(
      await one("select status, deleted_at is not null as deleted from public.vendors where id = $1", [id]),
    ).toEqual({
      status: "removed",
      deleted: true,
    });
  });

  it("lets a rejected kitchen fix things and submit again", async () => {
    const id = await submittedKitchen();
    await as(adminId, () =>
      db.query("select public.review_kitchen($1, 'rejected', 'Permit photo is blurry')", [id]),
    );
    await actAs(db, { userId: ownerId });
    expect(await errorCode(db, "select public.submit_my_kitchen()")).toBeNull();
  });
});

describe("terms the kitchen agreed to", () => {
  it("are copied when the agreement is accepted; changing them needs the owner to accept again before listing", async () => {
    const vendorId = await createKitchen(ownerId);
    await as(ownerId, () => db.query("select public.accept_vendor_agreement('draft-2026-12-22')"));
    expect(
      (await one("select agreement_terms from public.vendors where id = $1", [vendorId])).agreement_terms,
    ).toMatchObject({ commission_bps: 1500, daily_order_limit: 25 });
    expect(await as(ownerId, () => one("select public.my_terms_accepted() as ok"))).toEqual({ ok: true });
    // Make it listable, then an admin agrees 12% with the kitchen.
    await db.query(
      `update public.vendors set status = 'approved', permit_checked_at = now(), permit_expires_on = current_date + 90,
         payouts_enabled = true, stripe_account_id = 'acct_terms' where id = $1`,
      [vendorId],
    );
    await db.query("insert into public.vendor_zones values ($1, 'surrey')", [vendorId]);
    await db.query("insert into public.vendor_delivery_days values ($1, 1, '11:30', '13:30')", [vendorId]);
    await db.query("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [
      vendorId,
    ]);
    await db.query(
      `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
       values ($1, 'weekly', 'Week', 'Dal', 5, 6000)`,
      [vendorId],
    );
    const listed = async () =>
      (await one("select public.vendor_is_listed(v) as l from public.vendors v where id = $1", [vendorId])).l;
    expect(await listed()).toBe(true);
    await db.query("update public.vendors set commission_bps = 1200 where id = $1", [vendorId]);
    expect(await listed()).toBe(false);
    expect(await as(ownerId, () => one("select public.my_terms_accepted() as ok"))).toEqual({ ok: false });
    await as(ownerId, () => db.query("select public.accept_vendor_agreement('draft-2026-12-22')"));
    expect(await listed()).toBe(true);
  });
});

describe("test kitchens", () => {
  it("are sent for review and approved without documents, and never get a permit check", async () => {
    const vendorId = await createKitchen(ownerId);
    await as(ownerId, () => db.query("select public.accept_vendor_agreement('draft-2026-12-22')"));
    expect(await as(ownerId, () => errorCode(db, "select public.submit_my_kitchen()"))).toBe(RAISED);
    await as(adminId, () => db.query("select public.set_kitchen_test($1, true)", [vendorId]));
    await as(ownerId, () => db.query("select public.submit_my_kitchen()"));
    await as(adminId, () => db.query("select public.review_kitchen($1, 'approved', null)", [vendorId]));
    const v = await one(
      `select status, permit_checked_at, public.vendor_is_live(v) as live from public.vendors v where id = $1`,
      [vendorId],
    );
    expect(v).toEqual({ status: "approved", permit_checked_at: null, live: false });
    await db.query("update public.vendors set payouts_enabled = true where id = $1", [vendorId]);
    expect(
      (await one("select public.vendor_is_live(v) as live from public.vendors v where id = $1", [vendorId]))
        .live,
    ).toBe(true);
  });
});

describe("the server saving a kitchen's payout account", () => {
  it("works even where service_role may not run is_admin(), as on the hosted database", async () => {
    await db.query("revoke execute on function public.is_admin() from service_role");
    const [{ id }] = (
      await db.query(
        `insert into public.vendors (owner_id, business_name, base_city, phone, slug)
         values ($1, 'Payout Kitchen', 'surrey', '+16045550100', 'payout-kitchen') returning id`,
        [ownerId],
      )
    ).rows;
    await db.query("set role service_role");
    await db.query(
      "update public.vendors set stripe_account_id = 'acct_test', stripe_details_due = true, payouts_enabled = true where id = $1",
      [id],
    );
    await db.query("reset role");
    const row = (
      await db.query("select stripe_account_id, payouts_enabled from public.vendors where id = $1", [id])
    ).rows[0];
    expect(row).toEqual({ stripe_account_id: "acct_test", payouts_enabled: true });
  });
});
