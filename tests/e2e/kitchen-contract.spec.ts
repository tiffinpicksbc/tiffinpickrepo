import { expect, test } from "@playwright/test";
import { signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, signInWithLink, sql } from "./support";

// Founder, 2026-12-23: a contract for each kitchen, editable in admin before it is sent, signed by the kitchen.

test("an admin writes and sends a kitchen's contract; the owner reads and signs it", async ({
  page,
  browser,
}) => {
  const kitchenContext = await browser.newContext();
  const kitchenPage = await kitchenContext.newPage();
  const { kitchenId, name } = await signInWithKitchen(kitchenPage);

  try {
    await signInWithLink(page, { admin: true, next: `/admin/kitchens/${kitchenId}` });
    await page.getByRole("link", { name: "Contract", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Contract" })).toBeVisible();
    // Starts from the standard agreement and this kitchen's own terms.
    await expect(page.getByLabel("Title")).toHaveValue(`Kitchen agreement: ${name}`);
    const body = page.getByLabel("Contract", { exact: true });
    await expect(body).toHaveValue(/15% commission on each order's food/);
    await body.fill((await body.inputValue()) + "\n\nSpecial terms\n- SAMPLE: lunch deliveries only.");
    await page.getByRole("button", { name: "Start this contract" }).click();
    await expect(page.getByRole("heading", { name: "Version 1: draft" })).toBeVisible();
    await expectAccessible(page);

    // Nothing to sign until it is sent.
    await kitchenPage.goto("/kitchen/contract");
    await expect(kitchenPage.getByText("We haven't sent you an agreement yet.")).toBeVisible();

    await page.getByRole("button", { name: "Send to the kitchen" }).click();
    await expect(page.getByRole("heading", { name: /Version 1: waiting/ })).toBeVisible();

    await kitchenPage.goto("/kitchen");
    await kitchenPage.getByRole("link", { name: "Read and sign it" }).click();
    await expect(kitchenPage.getByRole("note")).toContainText("DRAFT");
    await expect(kitchenPage.getByRole("heading", { name: "Special terms" })).toBeVisible();
    await expect(kitchenPage.getByText("SAMPLE: lunch deliveries only.")).toBeVisible();
    await expectAccessible(kitchenPage);
    await kitchenPage.getByRole("button", { name: "Sign the agreement" }).click();
    await expect(kitchenPage.getByText("Type your full name to sign.")).toBeVisible();
    await kitchenPage.getByLabel("Your full name").fill("Asha Rao");
    await kitchenPage.getByRole("checkbox").check();
    await kitchenPage.getByRole("button", { name: "Sign the agreement" }).click();
    await expect(kitchenPage.getByRole("status").filter({ hasText: /Signed by Asha Rao on/ })).toBeVisible();
    await expect(kitchenPage.getByRole("button", { name: "Sign the agreement" })).toHaveCount(0);

    await page.reload();
    await expect(page.getByText(/Version 1: Signed by Asha Rao/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Write a new version" })).toBeVisible();
  } finally {
    await kitchenContext.close();
    await sql("delete from public.kitchen_contracts where vendor_id = $1", [kitchenId]);
  }
});
