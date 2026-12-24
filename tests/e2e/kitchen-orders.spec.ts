import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, formAlert, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("signed-out visitors cannot open the orders, prep sheet or delivery list", async ({ page }) => {
  for (const path of ["/kitchen/orders", "/kitchen/prep", "/kitchen/deliveries"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/kitchen\/login$/);
  }
});

test("a kitchen accepts one new order and declines another, and sees how full tomorrow is", async ({
  page,
}) => {
  test.slow();
  const { kitchenId } = await signInWithKitchen(page, 3);
  const first = await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Asha Patel" });
  const second = await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Bilal Khan" });
  await paidOrder(kitchenId, { status: "active", customer: "Chen Li" });

  await page.goto("/kitchen");
  await page.getByRole("link", { name: /Orders\s+2 new to accept/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();

  // Tomorrow: three meals of three, and a new kitchen takes up to 25 orders a day.
  const capacity = page.getByRole("region", { name: "How full the coming days are" });
  await expect(capacity.getByRole("listitem").nth(1)).toContainText("3 of 3 meals · 3 of 25 orders");
  await expect(capacity.getByRole("listitem").nth(1)).toContainText("Full");

  const inbox = page.getByRole("region", { name: "New orders (2)" });
  const firstCard = inbox.getByRole("listitem").filter({ hasText: first.code });
  await expect(firstCard).toContainText("Asha Patel");
  await expect(firstCard).toContainText("Weekday lunch · 1 meal");
  await expect(firstCard).toContainText("Ring the side door");
  // $65 + $3 delivery = $68 paid; the kitchen keeps $68 − $9.75 commission.
  await expect(firstCard).toContainText("$68");
  await expect(firstCard).toContainText("$58.25 after $9.75 commission");
  await firstCard.locator("summary", { hasText: "Receipt" }).click();
  const receipt = firstCard.getByRole("article", { name: /^Receipt for order / });
  await expect(receipt).toContainText("Customer paid$68.00");
  await expect(receipt).toContainText("Tiffin Picks commission-$9.75");
  await expect(receipt).toContainText("You earn$58.25");
  await expectAccessible(page);

  await firstCard.getByRole("button", { name: `Accept ${first.code}` }).click();
  const active = page.getByRole("region", { name: "Active orders (2)" });
  await expect(active.getByRole("listitem").filter({ hasText: first.code })).toContainText(
    "0 of 1 delivered",
  );

  // Declining needs a reason the customer will read.
  const secondCard = page.getByRole("region", { name: "New orders (1)" }).getByRole("listitem");
  await secondCard.locator("summary", { hasText: `Decline ${second.code}` }).click();
  await secondCard.getByRole("button", { name: "Decline and refund" }).click();
  await expect(secondCard.getByText("Tell the customer why, in a few words.")).toBeVisible();
  await secondCard.getByLabel("Reason for the customer").fill("Fully booked that week");
  await secondCard.getByRole("button", { name: "Decline and refund" }).click();
  const past = page.getByRole("region", { name: "Past orders" });
  await expect(past.getByRole("listitem").filter({ hasText: second.code })).toContainText(
    "You declined: Fully booked that week. No payment was taken.",
  );
  await expect(page.getByRole("region", { name: "New orders (0)" })).toContainText("No new orders");
  await expect(capacity.getByRole("listitem").nth(1)).toContainText("2 of 3 meals · 2 of 25 orders");
  await expectAccessible(page);

  expect(
    await sql(
      `select o.status, o.decline_reason, array_agg(d.status::text order by d.status) as meals
       from public.orders o join public.deliveries d on d.order_id = o.id
       where o.id in ($1, $2) group by o.id order by o.status`,
      [first.id, second.id],
    ),
  ).toEqual([
    { status: "active", decline_reason: null, meals: ["scheduled"] },
    { status: "declined", decline_reason: "Fully booked that week", meals: ["cancelled"] },
  ]);
});

test("a declined Stripe payment whose refund cannot reach Stripe stays pending and can be retried", async ({
  page,
}) => {
  const { kitchenId } = await signInWithKitchen(page);
  const order = await paidOrder(kitchenId, {
    status: "awaiting_kitchen",
    customer: "Dev Sharma",
    paymentIntent: `pi_e2e${Date.now()}`,
  });
  await page.goto("/kitchen/orders");
  const card = page.getByRole("listitem").filter({ hasText: order.code });
  await card.locator("summary", { hasText: `Decline ${order.code}` }).click();
  await card.getByLabel("Reason for the customer").fill("Closed for a family event");
  await card.getByRole("button", { name: "Decline and refund" }).click();

  const past = page.getByRole("region", { name: "Past orders" }).getByRole("listitem").filter({
    hasText: order.code,
  });
  await expect(past).toContainText("The refund has not gone through yet.");
  await past.getByRole("button", { name: "Try the refund again" }).click();
  await expect(formAlert(page)).toContainText("Stripe is still not answering");
  expect(
    await sql("select status, decline_refund_status from public.orders where id = $1", [order.id]),
  ).toEqual([{ status: "declined", decline_refund_status: "pending" }]);
});

test("other kitchens and customers never see a kitchen's orders", async ({ page, browser }) => {
  const { kitchenId } = await signInWithKitchen(page);
  const order = await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Esha Gill" });

  const other = await browser.newPage();
  await signInWithKitchen(other);
  for (const path of ["/kitchen/orders", "/kitchen/prep", "/kitchen/deliveries"]) {
    await other.goto(path);
    await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(other.getByText(order.code)).toHaveCount(0);
    await expect(other.getByText("Esha Gill")).toHaveCount(0);
  }
  await other.close();

  // A customer account has no kitchen: the portal asks them to set one up instead.
  const customer = await browser.newPage();
  await signInWithLink(customer, { next: "/kitchen/orders" });
  await expect(customer.getByRole("heading", { name: "Set up your kitchen" })).toBeVisible();
  await customer.close();
});
