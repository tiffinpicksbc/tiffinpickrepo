import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("a customer rates a delivered order; it shows on the kitchen page until an admin hides it", async ({
  page,
}) => {
  const comment = `Great rajma, test ${Date.now()}`;
  const me = await signInWithLink(page, { next: "/account" });
  const [{ id: orderId }] = await sql(
    `insert into public.orders (customer_id, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal,
       meals, customer_name, delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents,
       delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at)
     select $1, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
       commission_bps, commission_cents, paid_at
     from public.orders where code = 'TP-SAMPLE1' returning id`,
    [me.id],
  );
  await page.goto(`/account/orders/${orderId}`);
  await expect(page.getByRole("heading", { name: "Rate this kitchen" })).toHaveCount(0);

  await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
     select id, vendor_id, current_date - 1, '11:30', '13:30', 'delivered' from public.orders where id = $1`,
    [orderId],
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "Rate this kitchen" })).toBeVisible();
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Please rate taste.")).toBeVisible();
  await page.getByRole("group", { name: "Taste" }).getByText("5", { exact: true }).click();
  await page.getByRole("group", { name: "Portion" }).getByText("4", { exact: true }).click();
  await page.getByRole("group", { name: "On time" }).getByText("5", { exact: true }).click();
  await page.getByLabel("Your review").fill(comment);
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Thanks! Your review is saved.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Portion 4 out of 5" })).toBeChecked();
  await expectAccessible(page);

  await page.goto("/kitchens/sample-surrey-home-kitchen");
  await expect(page.getByRole("heading", { name: "Reviews" })).toBeVisible();
  await expect(page.getByText(comment)).toBeVisible();
  await expect(page.getByText("A customer in Surrey").first()).toBeVisible();

  const [{ vendor_id }] = await sql(`select vendor_id from public.orders where id = $1`, [orderId]);
  await page.context().clearCookies();
  await signInWithLink(page, { admin: true, next: `/admin/kitchens/${vendor_id}` });
  await page.goto(`/admin/kitchens/${vendor_id}`);
  const item = page.getByRole("listitem").filter({ hasText: comment });
  await item.getByLabel("Reason to hide").fill("Test review");
  await item.getByRole("button", { name: "Hide" }).click();
  await expect(item.getByText("Hidden: Test review")).toBeVisible();

  await page.goto("/kitchens/sample-surrey-home-kitchen");
  await expect(page.getByText(comment)).toHaveCount(0);
});
