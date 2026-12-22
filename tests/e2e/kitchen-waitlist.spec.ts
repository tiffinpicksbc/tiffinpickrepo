import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

// Capacity limits with a waitlist, on the SAMPLE Surrey kitchen. Tests run one at a time (workers: 1), and the
// kitchen is made full only for this test.

test.beforeEach(resetRateLimits);

const KITCHEN = "/kitchens/sample-surrey-home-kitchen";

test("a customer joins a full kitchen's waitlist, and can leave it", async ({ page }) => {
  const [{ id: plan, vendor_id: vendor }] = await sql(
    `select p.id, p.vendor_id from public.plans p join public.vendors v on v.id = p.vendor_id
     where v.slug = 'sample-surrey-home-kitchen' and p.name = 'SAMPLE Weekday lunch'`,
  );
  await sql(
    `insert into public.vendor_closed_dates (vendor_id, closed_on, reason)
     select $1, public.vancouver_today() + d, 'E2E full' from generate_series(0, 120) d on conflict do nothing`,
    [vendor],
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
    await sql("delete from public.vendor_closed_dates where vendor_id = $1 and reason = 'E2E full'", [
      vendor,
    ]);
  }
});
