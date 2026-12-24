import { expect, test } from "@playwright/test";
import { expectAccessible, service, signInWithLink, sql } from "./support";

// Customers delete their own account (founder, 2026-12-24).

test("a customer deletes their account from My orders", async ({ page }) => {
  const { id, email } = await signInWithLink(page, { next: "/account" });
  await sql("insert into public.waitlist_students (email, city) values ($1, 'surrey')", [email]);
  await page.reload();

  await page.getByRole("link", { name: "Delete my account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Delete my account" })).toBeVisible();
  await expect(page.getByText("What we keep")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("Tick the box to confirm.")).toBeVisible();

  await page.getByLabel("I understand my account and details will be deleted for good.").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("status")).toHaveText("Your account is deleted");

  const { data } = await service().auth.admin.getUserById(id);
  expect(data.user).toBeNull();
  expect(await sql("select 1 from public.waitlist_students where email = $1", [email])).toHaveLength(0);

  // Signed out: My orders asks to sign in again.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account\/login/);
});

test("deleting waits until running plans are cancelled or finished", async ({ page }) => {
  const { id } = await signInWithLink(page, { next: "/account/delete" });
  const [plan] = await sql(
    "select p.id as plan_id, p.vendor_id from public.plans p join public.vendors v on v.id = p.vendor_id where v.slug = 'sample-surrey-home-kitchen' and p.deleted_at is null limit 1",
  );
  await sql(
    `insert into public.orders (customer_id, vendor_id, plan_id, status, meals, customer_name, delivery_phone,
       delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents, commission_bps,
       commission_cents, paid_at)
     values ($1, $2, $3, 'active', 2, 'Test Customer', '+16045550111', 'surrey', '1 Test St', current_date, 4000, 0,
       4000, 1500, 600, now())`,
    [id, plan.vendor_id, plan.plan_id],
  );
  await page.reload();
  await expect(page.getByText(/You have a plan that's still running/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete my account" })).toHaveCount(0);
});
