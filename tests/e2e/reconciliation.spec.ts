import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("admins see Stripe check differences and mark them checked", async ({ page }) => {
  const [{ id: kitchenId }] = await sql(
    "select id from public.vendors where business_name like 'SAMPLE Surrey%' limit 1",
  );
  const subject = `e2e-${Date.now()}`;
  await sql(
    `insert into public.reconciliation_findings (run_on, kind, subject, vendor_id, expected_cents, actual_cents)
     values (current_date, 'kitchen_balance', $1, $2, 2550, 100)`,
    [subject, kitchenId],
  );

  await signInWithLink(page, { admin: true, next: "/admin/reconciliation" });
  await page.goto("/admin/reconciliation");
  await expect(page.getByRole("heading", { level: 1, name: "Stripe check" })).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: "differs from its ledger" }).last();
  await expect(card.getByText("$25.50")).toBeVisible();
  await expect(card.getByText("$1", { exact: true })).toBeVisible();
  await expectAccessible(page);

  await card.getByLabel("What you found or did").fill("Payout was on its way");
  await card.getByRole("button", { name: "Mark checked" }).click();
  await expect(page.getByText("Payout was on its way")).toBeVisible();
  await sql("delete from public.reconciliation_findings where subject = $1", [subject]);
});
