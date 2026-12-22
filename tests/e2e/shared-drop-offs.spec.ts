import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { resetRateLimits, sql } from "./support";

test.beforeEach(resetRateLimits);

test("meals for the same address are one stop on the delivery list", async ({ page }) => {
  const { kitchenId } = await signInWithKitchen(page);
  const riya = await paidOrder(kitchenId, {
    status: "active",
    customer: "Riya Shah",
    address: "88 University Dr, Unit 4",
  });
  await paidOrder(kitchenId, { status: "active", customer: "Omar Ali", address: "17 Fraser Hwy" });
  await paidOrder(kitchenId, {
    status: "active",
    customer: "Kabir Sen",
    address: "88 university dr., unit 4",
  });

  const [{ day }] = await sql(
    "select to_char(deliver_on, 'YYYY-MM-DD') as day from public.deliveries where order_id = $1",
    [riya.id],
  );
  await page.goto(`/kitchen/deliveries?date=${day}`);
  await expect(page.getByText("3 meals at 2 stops")).toBeVisible();
  const names = await page.getByRole("heading", { level: 3 }).allInnerTexts();
  expect(names.map((n) => n.split(" ·")[0])).toEqual(["Riya Shah", "Kabir Sen", "Omar Ali"]);
  await expect(page.getByText("Same address: meal 1 of 2 for this stop")).toBeVisible();
  await expect(page.getByText("Same address: meal 2 of 2 for this stop")).toBeVisible();
});
