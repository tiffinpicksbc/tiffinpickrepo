import { expect, test } from "@playwright/test";
import { signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, signInWithLink, sql } from "./support";

test("an admin marks a test kitchen: hidden from browse, labelled on its own page, listed on Testing", async ({
  page,
  browser,
}) => {
  // A listed kitchen in Surrey.
  const kitchenContext = await browser.newContext();
  const { kitchenId, name } = await signInWithKitchen(await kitchenContext.newPage());
  await kitchenContext.close();
  await sql(
    "update public.vendors set payouts_enabled = true, stripe_account_id = 'acct_e2e_' || $1 where id = $1",
    [kitchenId],
  );
  await sql("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
  await sql("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal', '{veg}')", [
    kitchenId,
  ]);
  await sql(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'weekly', 'Weekday lunch', 'Dal, rotis', 5, 6000)`,
    [kitchenId],
  );
  const [{ slug }] = await sql("select slug from public.vendors where id = $1", [kitchenId]);

  try {
    const admin = await signInWithLink(page, { admin: true, next: `/admin/kitchens/${kitchenId}` });
    await page.getByRole("button", { name: "Mark as test kitchen" }).click();
    await expect(page.getByRole("button", { name: "Make it a real kitchen" })).toBeVisible();

    await page.goto("/admin/testing");
    await expect(page.getByRole("heading", { level: 1, name: "Testing" })).toBeVisible();
    const [local, domain] = admin.email.split("@");
    await expect(page.getByText(`${local}+kitchen@${domain}`).first()).toBeVisible();
    await expect(page.getByText(`${local}+customer@${domain}`).first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Test kitchens" }).getByRole("link", { name }),
    ).toBeVisible();
    await expectAccessible(page);

    // The admin's +customer alias is a tester and sees it in browse; a stranger doesn't.
    const tester = await browser.newContext();
    const testerPage = await tester.newPage();
    await signInWithLink(testerPage, { next: "/account", email: `${local}+customer@${domain}` });
    await testerPage.goto("/kitchens");
    await expect(testerPage.getByRole("heading", { level: 3, name })).toBeVisible();
    await tester.close();
    const stranger = await browser.newContext();
    const strangerPage = await stranger.newPage();
    await signInWithLink(strangerPage, { next: "/account" });
    await strangerPage.goto("/kitchens");
    await expect(strangerPage.getByText(name)).toHaveCount(0);
    await stranger.close();

    await page.goto(`/kitchens/${slug}`);
    await expect(page.getByText("This is a test kitchen for trying Tiffin Picks.")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  } finally {
    // Other tests count the listed kitchens.
    await sql("update public.vendors set payouts_enabled = false where id = $1", [kitchenId]);
  }
});
