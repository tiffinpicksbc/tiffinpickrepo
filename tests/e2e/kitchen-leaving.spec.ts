import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, signInWithLink, sql } from "./support";

const inDays = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

test("a kitchen leaves: meals after its last day are cancelled, and an admin can undo it", async ({
  page,
  browser,
}) => {
  const { kitchenId } = await signInWithKitchen(page);
  const { id: orderId } = await paidOrder(kitchenId, { status: "active", customer: "Ravi", days: [1, 2, 9] });

  await page.goto("/kitchen");
  await page.getByRole("link", { name: "Leave Tiffin Picks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Leave Tiffin Picks" })).toBeVisible();
  await expect(page.getByText(/You have 1 open order, with meals scheduled up to/)).toBeVisible();
  // The suggested last day keeps every meal.
  await expect(page.getByLabel("Last delivery day")).toHaveValue(inDays(9));
  await expectAccessible(page);

  // Less than a week's notice is refused.
  await page.getByLabel("Last delivery day").fill(inDays(3));
  await page.getByLabel("Why you're leaving").fill("Moving to Calgary");
  await page.getByRole("checkbox", { name: /meals after my last day are cancelled/ }).check();
  await page.getByRole("button", { name: "Leave Tiffin Picks" }).click();
  await expect(page.getByText(/Please give at least 7 days' notice/)).toBeVisible();

  await page.reload();
  await page.getByLabel("Last delivery day").fill(inDays(8));
  await page.getByRole("button", { name: "Leave Tiffin Picks" }).click();
  await expect(page.getByText("Tick the box to confirm.")).toBeVisible();
  await page.getByLabel("Why you're leaving").fill("Moving to Calgary");
  await page.getByRole("checkbox", { name: /meals after my last day are cancelled/ }).check();
  await page.getByRole("button", { name: "Leave Tiffin Picks" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Leaving Tiffin Picks" })).toBeVisible();
  await expect(page.getByText("Done. Your customers have been emailed.")).toBeVisible();
  await expectAccessible(page);
  const meals = await sql("select status from public.deliveries where order_id = $1 order by deliver_on", [
    orderId,
  ]);
  expect(meals.map((m) => m.status)).toEqual(["scheduled", "scheduled", "cancelled"]);
  const [order] = await sql(
    "select exit_cancelled_meals, exit_notified_at from public.orders where id = $1",
    [orderId],
  );
  expect(order.exit_cancelled_meals).toBe(1);
  expect(order.exit_notified_at).not.toBeNull();

  await page.goto("/kitchen");
  await expect(page.getByText(/You're leaving Tiffin Picks\. Your last delivery day is/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Leave Tiffin Picks" })).toHaveCount(0);

  // An admin undoes it.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signInWithLink(admin, { admin: true, next: `/admin/kitchens/${kitchenId}` });
  await expect(
    admin.getByText(/Leaving Tiffin Picks: last delivery day .* Reason: Moving to Calgary/),
  ).toBeVisible();
  await admin.getByRole("button", { name: "Undo leaving" }).click();
  await expect(admin.getByRole("button", { name: "Undo leaving" })).toHaveCount(0);
  const [kitchen] = await sql("select leaving_on from public.vendors where id = $1", [kitchenId]);
  expect(kitchen.leaving_on).toBeNull();
  await adminContext.close();
  await page.goto("/kitchen");
  await expect(page.getByRole("link", { name: "Leave Tiffin Picks" })).toBeVisible();
});
