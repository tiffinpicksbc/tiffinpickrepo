import { expect, test } from "@playwright/test";
import { signInWithKitchen, paidOrder } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("a kitchen sees what it has earned; an admin checks the drafted payout", async ({ page, browser }) => {
  const { kitchenId, name } = await signInWithKitchen(page);
  // Three meals, $68 in all with delivery; one delivered 30 days ago, so the first-payout date has passed. The other
  // two are in later weeks (8 and 9 days away), so they are held: kitchens are paid in advance one week at a time.
  const order = await paidOrder(kitchenId, { status: "active", customer: "Asha", days: [-30, 8, 9] });
  await sql(
    `update public.deliveries set status = 'delivered' where order_id = $1 and deliver_on < current_date`,
    [order.id],
  );
  await sql(
    `insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
     values ($1, $2, 'charge', 7400, $3, 'Order ' || $4), ($1, $2, 'application_fee', -975, $3, 'Commission')`,
    [kitchenId, order.id, `ch_e2e_${order.id}`, order.code],
  );
  await sql("update public.vendors set first_approved_at = now() - interval '90 days' where id = $1", [
    kitchenId,
  ]);

  await page.goto("/kitchen");
  await page.getByRole("link", { name: /Earnings and payouts/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Earnings and payouts" })).toBeVisible();
  // $64.25 for the kitchen, $21.41 a meal (whole cents); the two meals in later weeks are held.
  await expect(page.getByText("$64.25").first()).toBeVisible();
  await expect(page.getByText("−$42.84")).toBeVisible();
  await expect(page.getByText("$21.41")).toBeVisible();
  await expect(page.getByText("Tiffin Picks commission")).toBeVisible();
  await expectAccessible(page);

  await sql(
    `insert into public.payouts (vendor_id, run_on, balance_cents, held_cents, reserve_cents, amount_cents)
     values ($1, current_date, 6425, 4284, 0, 2141)`,
    [kitchenId],
  );
  const admin = await (await browser.newContext()).newPage();
  await signInWithLink(admin, { admin: true, next: "/admin/payouts" });
  await admin.goto("/admin/payouts");
  const card = admin.getByRole("listitem").filter({ hasText: name });
  await expect(card.getByText("$21.41").first()).toBeVisible();
  await expectAccessible(admin);
  await card.getByRole("button", { name: "Approve and pay $21.41" }).click();
  await expect(card.getByText("Stripe is not set up on this site, so nothing was paid.")).toBeVisible();

  await card.getByRole("button", { name: "Skip" }).click();
  await expect(card.getByText("Say why the payout is skipped.")).toBeVisible();
  await card.getByLabel("Reason to skip").fill("Checking a complaint first");
  await card.getByRole("button", { name: "Skip" }).click();
  // Decided payouts move to the history.
  await expect(admin.getByRole("listitem").filter({ hasText: name })).toContainText(
    "Skipped $21.41 · Checking a complaint first",
  );

  await page.reload();
  await expect(page.getByText("Held over to the next payout")).toBeVisible();
});
