import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

// A tiny valid JPEG header is enough: the server checks the file's first bytes, not its name.
const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]);

test("a customer reports a problem with a delivered meal, with a photo, once", async ({ page }) => {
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
  await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
     select $1, vendor_id, current_date - 1, '11:30', '13:30', 'delivered' from public.orders where id = $1`,
    [orderId],
  );

  await page.goto(`/account/orders/${orderId}`);
  await page.getByRole("link", { name: "Report a problem" }).click();
  await expect(page.getByRole("heading", { name: "Report a problem" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Please pick what went wrong.")).toBeVisible();

  await page.getByLabel("What went wrong?").selectOption("quality");
  await page.getByLabel("Tell us what happened").fill("The dal was sour and the rice was cold.");
  await page.getByLabel(/Photo/).setInputFiles({ name: "meal.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await page.getByRole("button", { name: "Send report" }).click();

  await expect(page).toHaveURL(new RegExp(`/account/orders/${orderId}\\?done=reported`));
  await expect(page.getByText("Thanks for telling us.")).toBeVisible();
  await expect(page.getByText(/Problem reported \(food quality\): We're looking into it/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Report a problem" })).toHaveCount(0);

  const [issue] = await sql(`select kind, photo_path from public.issues where order_id = $1`, [orderId]);
  expect(issue.kind).toBe("quality");
  expect(issue.photo_path).toMatch(new RegExp(`^${me.id}/.+\\.jpg$`));
});

test("an admin decides a reported problem and records a payout deduction", async ({ page }) => {
  const [{ id: customerId }] = await sql(
    `select id from auth.users where email = 'sample-customer-1@example.invalid'`,
  );
  const [{ id: orderId }] = await sql(
    `insert into public.orders (customer_id, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal,
       meals, customer_name, delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents,
       delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at)
     select customer_id, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal, meals, customer_name,
       delivery_phone, delivery_city, delivery_address, starts_on, subtotal_cents, delivery_fee_cents, total_cents,
       commission_bps, commission_cents, paid_at
     from public.orders where code = 'TP-SAMPLE1' returning id`,
  );
  const [delivery] = await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status)
     select id, vendor_id, current_date - 2, '11:30', '13:30', 'delivered' from public.orders where id = $1
     returning id, order_id, vendor_id`,
    [orderId],
  );
  const [{ id: issueId }] = await sql(
    `insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
     select $1, $2, customer_id, $3, 'late', 'Lunch came at 3pm, two hours late.' from public.orders where id = $1 returning id`,
    [delivery.order_id, delivery.id, delivery.vendor_id],
  );

  await signInWithLink(page, { admin: true, next: "/admin/issues" });
  await page.goto("/admin/issues");
  await page
    .getByRole("link", { name: /Arrived late/ })
    .first()
    .click();
  await expect(page.getByText("Lunch came at 3pm, two hours late.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Decide" }).click();
  await expect(page.getByText("Say who is responsible.")).toBeVisible();
  await page.getByLabel("Refund (CAD)").fill("0");
  await page.getByLabel("Who is responsible?").selectOption("kitchen");
  await page.getByLabel("Note to the customer").fill("The kitchen has been told.");
  await page.getByRole("button", { name: "Decide" }).click();
  await expect(page.getByText("Decided.")).toBeVisible();
  const [issue] = await sql(`select status, kitchen_at_fault from public.issues where id = $1`, [issueId]);
  expect(issue).toEqual({ status: "resolved", kitchen_at_fault: true });

  await page.getByLabel("Amount (CAD)").fill("15");
  await page.getByLabel("Reason (the kitchen sees it)").fill("Dispute fee on a late order");
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText("Deduction recorded.")).toBeVisible();
  const [entry] = await sql(
    `select amount_cents from public.ledger_entries where vendor_id = $1 and kind = 'adjustment'
     and note = 'Dispute fee on a late order'`,
    [delivery.vendor_id],
  );
  expect(entry.amount_cents).toBe(-1500);
});
