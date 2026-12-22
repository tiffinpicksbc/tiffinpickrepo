import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("closing a day moves booked meals to the end of the plan, and the customer sees why", async ({
  page,
  browser,
}) => {
  const { kitchenId } = await signInWithKitchen(page);
  const order = await paidOrder(kitchenId, { status: "active", customer: "Meera", days: [3, 4] });
  const [{ closed_on }] = await sql(
    `select to_char(public.vancouver_today() + 3, 'YYYY-MM-DD') as closed_on`,
  );

  await page.goto("/kitchen/delivery");
  await page.getByLabel("Closed on").fill(closed_on);
  await page.getByLabel(/Reason/).fill("Diwali");
  await page.getByRole("button", { name: /Add closed date/i }).click();
  await expect(page.getByText("1 booked meal was moved to the end of its plan")).toBeVisible();

  const meals = await sql(
    `select deliver_on - public.vancouver_today() as day, status from public.deliveries where order_id = $1
     order by deliver_on`,
    [order.id],
  );
  expect(meals).toEqual([
    { day: 3, status: "skipped" },
    { day: 4, status: "scheduled" },
    { day: 5, status: "scheduled" },
  ]);

  // The customer sees the reason on their order.
  const customer = await (await browser.newContext()).newPage();
  const me = await signInWithLink(customer, { next: "/account" });
  await sql("update public.orders set customer_id = $1 where id = $2", [me.id, order.id]);
  await customer.goto(`/account/orders/${order.id}`);
  await expect(customer.getByText("Kitchen closed, moved to the end")).toBeVisible();
});
