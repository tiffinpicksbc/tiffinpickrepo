import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, sql } from "./support";

// GST is the kitchen's choice (founder, 2026-12-24): it enters its GST number and switches GST on in the portal.

test.beforeEach(resetRateLimits);

test("a kitchen switches GST on in its portal, and its new orders charge GST with its number on the receipt", async ({
  page,
}) => {
  const { kitchenId } = await signInWithKitchen(page);
  await page.goto("/kitchen/gst");
  await expect(page.getByRole("heading", { name: "GST", level: 1 })).toBeVisible();
  await expectAccessible(page);

  // Switching it on needs a properly written GST number.
  await page.getByLabel(/Charge GST on my orders/).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter your GST number to charge GST.")).toBeVisible();
  await page.getByLabel(/GST number/).fill("123456789");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/9 digits, RT and 4 digits, like 123456789RT0001\.$/)).toBeVisible();

  await page.getByLabel(/GST number/).fill("123 456 789 rt 0001");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Saved. New orders add GST and show your GST number on the receipt.",
  );
  const [v] = await sql("select charges_gst, gst_number from public.vendors where id = $1", [kitchenId]);
  expect(v).toEqual({ charges_gst: true, gst_number: "123456789RT0001" });

  // A new order adds 5% on food and delivery; the receipt shows it and the GST number.
  const order = await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Gita Test" });
  const [o] = await sql(
    "select subtotal_cents, delivery_fee_cents, tax_cents from public.orders where id = $1",
    [order.id],
  );
  expect(o.tax_cents).toBe(Math.round((o.subtotal_cents + o.delivery_fee_cents) * 0.05));
  await page.goto("/kitchen/orders");
  const card = page.getByRole("listitem").filter({ hasText: order.code });
  await card.locator("summary", { hasText: "Receipt" }).click();
  const receipt = card.getByRole("article", { name: /^Receipt for order / });
  await expect(receipt).toContainText("GST no. 123456789RT0001");
  await expect(receipt).toContainText(`GST (5%)$${(o.tax_cents / 100).toFixed(2)}`);

  // Switching it off affects new orders only.
  await page.goto("/kitchen/gst");
  await page.getByLabel(/Charge GST on my orders/).uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved. New orders don't charge GST.");
  const later = await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Gita Test" });
  const [l] = await sql("select tax_cents from public.orders where id = $1", [later.id]);
  expect(l.tax_cents).toBe(0);
  const [first] = await sql("select tax_cents from public.orders where id = $1", [order.id]);
  expect(first.tax_cents).toBe(o.tax_cents);
});
