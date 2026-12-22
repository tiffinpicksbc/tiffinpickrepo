import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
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
  await expect(
    page.getByText(/Problem reported \(food quality\): Waiting for the kitchen's answer/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Report a problem" })).toHaveCount(0);

  const [issue] = await sql(`select kind, photo_path from public.issues where order_id = $1`, [orderId]);
  expect(issue.kind).toBe("quality");
  expect(issue.photo_path).toMatch(new RegExp(`^${me.id}/.+\\.jpg$`));
});

test("the kitchen answers a problem; admins see the answer and can still adjust payouts", async ({
  page,
  browser,
}) => {
  const { kitchenId } = await signInWithKitchen(page);
  const order = await paidOrder(kitchenId, { status: "active", customer: "Asha Patel", days: [1] });
  const [delivery] = await sql(
    `update public.deliveries set status = 'delivered', deliver_on = deliver_on - 2 where order_id = $1
     returning id`,
    [order.id],
  );
  const [{ id: issueId }] = await sql(
    `insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
     select id, $2, customer_id, vendor_id, 'late', 'Lunch came at 3pm, two hours late.' from public.orders
     where id = $1 returning id`,
    [order.id, delivery.id],
  );

  await page.goto("/kitchen");
  await expect(page.getByRole("link", { name: /Problems\s+1 to answer/ })).toBeVisible();
  await page.goto("/kitchen/problems");
  await expect(page.getByText("Lunch came at 3pm, two hours late.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Send answer" }).click();
  await expect(page.getByText("Tell the customer why there is no refund.")).toBeVisible();
  // Refunds move money on Stripe; the test site has no Stripe keys.
  await page.getByLabel("Refund (CAD)").fill("5");
  await page.getByRole("button", { name: "Send answer" }).click();
  await expect(page.getByText("Refunds aren't switched on yet. Answer with a note for now.")).toBeVisible();
  await page.getByLabel("Refund (CAD)").fill("0");
  await page.getByLabel("Note to the customer").fill("Sorry, traffic on 72 Ave. Tomorrow's is on us early.");
  await page.getByRole("button", { name: "Send answer" }).click();
  // It moves to the answered list, with the note the customer was emailed.
  await expect(
    page
      .getByRole("region", { name: "Answered" })
      .getByText(/The kitchen answered: no refund · "Sorry, traffic/),
  ).toBeVisible();
  await expect(page.getByText("Nothing to answer.")).toBeVisible();
  const [issue] = await sql(`select status, refund_cents, resolution_note from public.issues where id = $1`, [
    issueId,
  ]);
  expect(issue).toEqual({
    status: "rejected",
    refund_cents: 0,
    resolution_note: "Sorry, traffic on 72 Ave. Tomorrow's is on us early.",
  });

  const context = await browser.newContext();
  const admin = await context.newPage();
  await signInWithLink(admin, { admin: true, next: `/admin/issues/${issueId}` });
  await admin.goto(`/admin/issues/${issueId}`);
  await expect(admin.getByText("The kitchen answered: no refund")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Decide" })).toHaveCount(0);
  await expectAccessible(admin);
  await admin.getByLabel("Amount (CAD)").fill("15");
  await admin.getByLabel("Reason (the kitchen sees it)").fill("Dispute fee on a late order");
  await admin.getByRole("button", { name: "Record" }).click();
  await expect(admin.getByText("Stripe is not set up on this site, so no money can move.")).toBeVisible();
  await context.close();
});
