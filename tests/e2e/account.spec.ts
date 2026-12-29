import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, service, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

/** Gives a customer their own copy of a sample order (and its meals), so parallel tests never share one. */
async function giveOrder(customerId: string, from: string, overrides: { status?: string } = {}) {
  const [{ id }] = await sql(
    `insert into public.orders (customer_id, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal,
       meals, customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, starts_on,
       subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at)
     select $1, vendor_id, plan_id, coalesce($3::public.order_status, status), plan_name, plan_kind,
       what_is_in_a_meal, meals, customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes,
       starts_on, subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at
     from public.orders where code = $2 returning id`,
    [customerId, from, overrides.status ?? null],
  );
  await sql(
    `insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end, status, courier_name,
       eta_from, eta_to)
     select $1, d.vendor_id, d.deliver_on, d.window_start, d.window_end, d.status, d.courier_name, d.eta_from, d.eta_to
     from public.deliveries d join public.orders o on o.id = d.order_id where o.code = $2`,
    [id, from],
  );
  return id as string;
}

test("signed-out visitors are asked to sign in, and come back to where they were going", async ({ page }) => {
  await page.goto("/account/orders/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Forders%2F/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expectAccessible(page);
  await page.goto("/account/login?next=https://evil.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("/account");
});

test("a new customer sees no orders yet", async ({ page }) => {
  await signInWithLink(page, { next: "/account" });
  await expect(page.getByRole("heading", { name: "My orders" })).toBeVisible();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/account\/login$/);
});

test("customers see their orders, meals and dispatch details, and nobody else's", async ({
  page,
  browser,
}) => {
  const me = await signInWithLink(page, { next: "/account" });
  const orderId = await giveOrder(me.id, "TP-SAMPLE1");
  await sql(
    `update public.deliveries set status = 'out_for_delivery', courier_name = 'Raj',
       eta_from = now() + interval '10 minutes', eta_to = now() + interval '40 minutes'
     where id = (select id from public.deliveries where order_id = $1 order by deliver_on limit 1)`,
    [orderId],
  );
  await page.reload();
  const card = page.getByRole("link", { name: /SAMPLE Surrey Home Kitchen/ });
  await expect(card).toContainText("SAMPLE Weekday lunch · 5 meals · $80");
  await expect(card).toContainText("Active");
  await card.click();
  await expect(page.getByRole("heading", { level: 1, name: "SAMPLE Surrey Home Kitchen" })).toBeVisible();
  const meals = page.getByRole("region", { name: "Meals" });
  await expect(meals.getByRole("listitem")).toHaveCount(5);
  await expect(meals.getByRole("listitem").first()).toContainText("Raj is on the way.");
  await expect(meals.getByRole("listitem").first()).toContainText("Out for delivery");
  // The founder's printer prints the real receipt when it scrolls into view: food, delivery, total paid; no tip
  // or tax. "Print or save as PDF" prints the real receipt document.
  await page.getByRole("heading", { name: "Receipt", exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Tear off" })).toBeVisible();
  const receipt = page.getByRole("group", { name: "Receipt from SAMPLE Surrey Home Kitchen" });
  await expect(receipt).toContainText(/Order TP-\w+5 meals/);
  await expect(receipt).toContainText("SAMPLE Weekday lunch65.00");
  await expect(receipt).toContainText("Delivery15.00");
  await expect(receipt).toContainText("Total paid$80.00");
  await expect(receipt).not.toContainText(/tip|tax/i);
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await expect(page.getByRole("link", { name: "604-555-0101" }).first()).toHaveAttribute(
    "href",
    "tel:+16045550101",
  );
  await expect(page.getByRole("region", { name: "Plan", exact: true })).toContainText("Total paid");
  await expectAccessible(page);

  // Another customer cannot open it.
  const other = await browser.newPage();
  await signInWithLink(other, { next: `/account/orders/${orderId}` });
  await expect(
    other.getByRole("heading", { name: "Page not found" }).or(other.getByText("404")),
  ).toBeVisible();
  await other.close();
});

test("an order waiting for the kitchen says so", async ({ page }) => {
  const me = await signInWithLink(page, { next: "/account" });
  const orderId = await giveOrder(me.id, "TP-SAMPLE2");
  await page.goto(`/account/orders/${orderId}`);
  await expect(page.getByText("Waiting for the kitchen to accept the order", { exact: true })).toBeVisible();
  await expect(page.getByText("If it can't take yours, you get a full refund.")).toBeVisible();
});

test("customers skip a meal, pause and resume, then cancel with a refund", async ({ page }) => {
  const me = await signInWithLink(page, { next: "/account" });
  const orderId = await giveOrder(me.id, "TP-SAMPLE1");
  await page.goto(`/account/orders/${orderId}`);
  const meals = page.getByRole("region", { name: "Meals" }).getByRole("listitem");
  await expect(meals).toHaveCount(5);

  // Skip the last meal: it moves to the end of the plan.
  await page
    .getByRole("button", { name: /^Skip / })
    .last()
    .click();
  await expect(page.getByText("Skipped. That meal now comes at the end of your plan.")).toBeVisible();
  await expect(meals).toHaveCount(6);
  await expect(meals.filter({ hasText: "Skipped" })).toHaveCount(1);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Pause plan" }).click();
  await expect(page.getByText(/^Paused\./)).toBeVisible();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Resume plan" }).click();
  await expect(page.getByText("Resumed. Your meals are back on the schedule.")).toBeVisible();

  // Cancelling needs the box ticked, then refunds every meal not yet on its way.
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("Tick the box to confirm you want to cancel.")).toBeVisible();
  await page.getByLabel(/Yes, cancel this order and refund \$80\./).check();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(
    page.getByText(
      "Cancelled. $80 is on its way back to your card. It usually arrives in 5 to 10 business days.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Skip / })).toHaveCount(0);
});

test("cancelling a plan keeps the meals of the week already paid to the kitchen", async ({ page }) => {
  const me = await signInWithLink(page, { next: "/account" });
  const orderId = await giveOrder(me.id, "TP-SAMPLE1");
  // One meal this Sunday, the rest in later weeks; this kitchen keeps the paid week.
  await sql("update public.orders set cancel_notice_weeks = 1 where id = $1", [orderId]);
  // Out of the way first, so no move lands on a day another meal still has (one meal a day per order).
  await sql("update public.deliveries set deliver_on = deliver_on + 1000 where order_id = $1", [orderId]);
  await sql(
    `update public.deliveries d set deliver_on = public.week_end() + 7 * (r.n - 1)::int
       from (select id, row_number() over (order by deliver_on) as n from public.deliveries where order_id = $1) r
      where d.id = r.id`,
    [orderId],
  );
  await page.goto(`/account/orders/${orderId}`);
  await expect(
    page.getByText(/If you cancel now, your meal up to .+ still comes: the kitchen is paid/),
  ).toBeVisible();
  await page.getByLabel(/Yes, cancel this plan after .+ and refund \$\d+/).check();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(
    page.getByRole("note").filter({ hasText: "You cancelled this plan. Your last meal is on" }),
  ).toBeVisible();
  await expect(page.getByRole("note")).toContainText(
    /the meals after that were cancelled and \$\d+ refunded/,
  );
  await expect(page.getByRole("button", { name: /^Skip / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause plan" })).toHaveCount(0);
  await expectAccessible(page);
});

test("customers can sign in with the code from the email instead of the link", async ({ page }) => {
  const email = `code-${Date.now()}@example.invalid`;
  await page.goto("/account/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link and code" }).click();
  await expect(page.getByText(/We've emailed .* a sign-in link and a code/)).toBeVisible();
  await page.getByLabel("Code from the email").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/That code didn't work/)).toBeVisible();
  // The newest code for this address (the test reads it the way the email would show it).
  const { data, error } = await service().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  await page.getByLabel("Code from the email").fill(data.properties.email_otp);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My orders" })).toBeVisible();
  await expectAccessible(page);
});

test("the change cut-off customers see is the one admins set", async ({ page }) => {
  const me = await signInWithLink(page, { next: "/account" });
  const orderId = await giveOrder(me.id, "TP-SAMPLE1");
  try {
    await sql("update public.platform_settings set change_cutoff_hours = 13 where id");
    await page.goto(`/account/orders/${orderId}`);
    await expect(page.getByText("Changes close 13 hours before a delivery.")).toBeVisible();
  } finally {
    await sql("update public.platform_settings set change_cutoff_hours = 12 where id");
  }
});
