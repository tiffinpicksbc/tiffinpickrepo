import { expect, test } from "@playwright/test";
import { paidOrder } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

// Capacity limits with a waitlist, on the SAMPLE Surrey kitchen. Tests run one at a time (workers: 1), and the
// kitchen is made full only for this test, then put back as it was.

test.beforeEach(resetRateLimits);

const KITCHEN = "/kitchens/sample-surrey-home-kitchen";

test("a customer joins a full kitchen's waitlist, and can leave it", async ({ page }) => {
  const [{ id: plan, vendor_id: vendor }] = await sql(
    `select p.id, p.vendor_id from public.plans p join public.vendors v on v.id = p.vendor_id
     where v.slug = 'sample-surrey-home-kitchen' and p.name = 'SAMPLE Weekday lunch'`,
  );
  // Full: a limit of 1 meal a day, and a filler order with a meal on every day checkout looks at. (Closing the
  // days instead would move the sample orders' meals, which other tests rely on.)
  const [{ daily_capacity: capacity }] = await sql(
    "select daily_capacity from public.vendors where id = $1",
    [vendor],
  );
  await sql("update public.vendors set daily_capacity = 1 where id = $1", [vendor]);
  const filler = await paidOrder(vendor, {
    status: "awaiting_kitchen",
    customer: "E2E filler",
    days: [0],
  });
  await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
     select $1, $2, public.vancouver_today() + d, '11:30', '13:30' from generate_series(1, 121) d`,
    [filler.id, vendor],
  );
  try {
    const me = await signInWithLink(page, { next: `${KITCHEN}/order?plan=${plan}` });
    await page.goto(`${KITCHEN}/order?plan=${plan}`);
    await expect(page.getByText("is full for the coming weeks")).toBeVisible();
    await expectAccessible(page);

    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByText("You're on the waitlist. We'll email you once")).toBeVisible();
    const [{ n }] = await sql(
      "select count(*)::int as n from public.kitchen_waitlist where customer_id = $1 and left_at is null",
      [me.id],
    );
    expect(n).toBe(1);

    await page.reload();
    await page.getByRole("button", { name: "Leave the waitlist" }).click();
    await expect(page.getByRole("button", { name: "Join the waitlist" })).toBeVisible();
  } finally {
    await sql("delete from public.deliveries where order_id = $1", [filler.id]);
    await sql("delete from public.orders where id = $1", [filler.id]);
    await sql("update public.vendors set daily_capacity = $2 where id = $1", [vendor, capacity]);
  }
});
