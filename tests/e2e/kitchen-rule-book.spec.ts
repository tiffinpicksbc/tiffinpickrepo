import { expect, test } from "@playwright/test";
import { signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, signInWithLink, sql } from "./support";

// Founder, 2026-12-25: a kitchen rule book, never public, kept in admin and shared with a kitchen that asks; its numbers
// are settings on /admin/terms.

test("an admin sets the rates, edits the rule book and shares it; only that kitchen reads it", async ({
  page,
  browser,
}) => {
  const kitchenContext = await browser.newContext();
  const kitchenPage = await kitchenContext.newPage();
  const { kitchenId } = await signInWithKitchen(kitchenPage);

  try {
    // Before anything is shared, the kitchen is told how to ask.
    await kitchenPage.goto("/kitchen/rule-book");
    await expect(kitchenPage.getByText(/we'll share our rule book with you here/)).toBeVisible();

    await signInWithLink(page, { admin: true, next: "/admin/terms" });
    const model = page.getByRole("region", { name: "Commission by who found the customer" });
    await expect(model).toContainText("15% on a customer we found for their first 2 months");
    await model.getByLabel("Kitchen's own customers (%)").fill("6");
    await model.getByRole("button", { name: "Save commission rules" }).click();
    await expect(model.getByRole("status")).toContainText("Saved.");
    await expectAccessible(page);

    await model.getByRole("link", { name: "kitchen rule book" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Kitchen rule book" })).toBeVisible();
    const preview = page.getByRole("region", { name: "What a kitchen reads" });
    await expect(preview.getByRole("note")).toContainText("DRAFT");
    await expect(preview).toContainText(
      "Customers we found: 15% for their first 2 months with your kitchen, then 10%.",
    );
    await expect(preview).toContainText("Your own customers: 6%, from the start.");
    await expect(preview).toContainText("Your own customers get a $5 welcome credit.");
    await expectAccessible(page);

    const text = page.getByLabel("Rule book text");
    await text.fill((await text.inputValue()) + "\n\n7. SAMPLE extra part\n\nOwn customers pay {own_rate}.");
    await page.getByRole("button", { name: "Save as a new version" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Saved as version \d+/ })).toBeVisible();
    await page.reload();
    await expect(preview).toContainText("Own customers pay 6%.");

    await page.goto(`/admin/kitchens/${kitchenId}`);
    await expect(page.getByText("Rule book not shared yet.")).toBeVisible();
    await page.getByRole("button", { name: "Share the rule book" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rule book shared." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Share the rule book again" })).toBeVisible();

    await kitchenPage.goto("/kitchen");
    await kitchenPage.getByRole("link", { name: "Rule book" }).click();
    await expect(kitchenPage.getByRole("heading", { level: 1, name: "Rule book" })).toBeVisible();
    await expect(kitchenPage.getByRole("note")).toContainText("DRAFT");
    await expect(kitchenPage.getByText("Own customers pay 6%.")).toBeVisible();
    await expect(kitchenPage.getByText("Your own customers: 6%, from the start.")).toBeVisible();
    await expectAccessible(kitchenPage);

    // Admin pages stay closed to the kitchen.
    await kitchenPage.goto("/admin/rule-book");
    await expect(kitchenPage).toHaveURL(/error=not-admin|\/admin\/login/);
  } finally {
    await kitchenContext.close();
    await sql("delete from public.kitchen_rule_book_shares where vendor_id = $1", [kitchenId]);
    await sql("delete from public.kitchen_rule_books where body like '%SAMPLE extra part%'");
    await sql("update public.platform_settings set own_customer_commission_bps = 500 where id");
  }
});

test("the rule book is not public", async ({ page }) => {
  await page.goto("/admin/rule-book");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/kitchen/rule-book");
  await expect(page).toHaveURL(/\/kitchen\/login/);
});
