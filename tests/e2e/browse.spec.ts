import { expect, test } from "@playwright/test";
import { expectAccessible } from "./support";

// Browsing live kitchens. The local seed lists two SAMPLE kitchens (Surrey and Burnaby); the third is still
// in review, so it must never appear.

const SURREY = "SAMPLE Surrey Home Kitchen";
const BURNABY = "SAMPLE Burnaby Veg Tiffin";
const names = (page: import("@playwright/test").Page) =>
  page.getByRole("region", { name: /kitchens? / }).getByRole("heading", { level: 3 });

test("customers browse listed kitchens and narrow them down", async ({ page }) => {
  await page.goto("/kitchens");
  await expect(
    page.getByRole("heading", { level: 1, name: "Find tiffin that delivers to you" }),
  ).toBeVisible();
  await expect(names(page)).toHaveText([BURNABY, SURREY]); // cheapest per meal first
  await expect(page.getByText("Permit checked").first()).toBeVisible();
  await expect(page.getByText("SAMPLE Vancouver Tiffins")).toHaveCount(0);
  await expectAccessible(page);

  await page.goto("/kitchens?city=vancouver");
  await expect(page.getByRole("heading", { name: "1 kitchen delivers to Vancouver" })).toBeVisible();
  await expect(names(page)).toHaveText([BURNABY]);

  await page.goto("/kitchens?diet=non_veg");
  await expect(names(page)).toHaveText([SURREY]);
  await page.goto("/kitchens?avoid=peanuts");
  await expect(names(page)).toHaveText([SURREY]);
  await page.goto("/kitchens?day=6");
  await expect(names(page)).toHaveText([BURNABY]);
  await page.goto("/kitchens?trial=1&max=1200&sort=name");
  await expect(names(page)).toHaveText([BURNABY, SURREY]);

  // The price range (two handles): moving the top handle down with the keyboard narrows the list.
  await page.goto("/kitchens?sort=name");
  const top = page.getByRole("slider", { name: "Highest price a meal" });
  const bottom = page.getByRole("slider", { name: "Lowest price a meal" });
  await expect(page.getByText("Any price")).toBeVisible();
  const lowest = Number(await bottom.getAttribute("min"));
  const highest = Number(await top.getAttribute("max"));
  await top.focus();
  for (let v = highest; v > lowest; v -= 100) await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(`Up to $${lowest / 100}`)).toBeVisible();
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page).toHaveURL(new RegExp(`max=${lowest}`));
  await expect(
    page.getByRole("heading", { name: new RegExp(`up to \\$${lowest / 100} a meal`) }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.goto("/kitchens?city=chilliwack");
  await expect(page.getByText("No kitchens match yet")).toBeVisible();

  // Meal styles (founder, 2026-12-24): both sample kitchens cook traditional Indian meals.
  await page.goto("/kitchens?style=indian");
  await expect(names(page)).toHaveText([BURNABY, SURREY]);
  await expect(page.getByText("Traditional Indian").first()).toBeVisible();
  await page.goto("/kitchens?style=high_protein");
  await expect(page.getByText("No kitchens match yet")).toBeVisible();
});

// City search (founder, 2026-12-29): a town shows only kitchens that deliver to its city, nearest first, and a town
// outside our cities gets none.
test("a town shows the kitchens that deliver there, nearest first, and never others", async ({ page }) => {
  await page.goto("/kitchens?town=Ladner");
  await expect(
    page.getByRole("heading", { name: "1 kitchen delivers to Delta, nearest to Ladner first" }),
  ).toBeVisible();
  await expect(names(page)).toHaveText([SURREY]);
  await expect(page.getByLabel("Sort by")).toHaveValue("nearest");
  await expect(page.getByLabel("Your city")).toHaveValue("delta");

  // Changing the sort keeps the town.
  await page.getByLabel("Sort by").selectOption("name");
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page).toHaveURL(/town=Ladner/);
  await expect(page).toHaveURL(/sort=name/);

  await page.goto("/kitchens?town=Kamloops");
  await expect(page.getByRole("heading", { name: "No kitchen delivers to Kamloops yet" })).toBeVisible();
  await expect(names(page)).toHaveCount(0);
  await expectAccessible(page);
});

test("the filter form works with chips and selects", async ({ page }) => {
  await page.goto("/kitchens");
  await page.locator("label").filter({ hasText: "Non-vegetarian" }).click();
  await expect(page).toHaveURL(/diet=non_veg/);
  await expect(names(page)).toHaveText([SURREY]);
  await page.getByLabel("Delivery day").selectOption("6");
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page.getByText("No kitchens match yet")).toBeVisible();
});

test("a kitchen page shows plans, delivery, the coming menu and allergens, and nothing private", async ({
  page,
}) => {
  await page.goto("/kitchens");
  await page.getByRole("link", { name: `See menu and plans for ${SURREY}` }).click();
  await expect(page).toHaveURL(/\/kitchens\/sample-surrey-home-kitchen$/);
  await expect(page.getByRole("heading", { level: 1, name: SURREY })).toBeVisible();
  await expect(page.getByText("Our team checked this kitchen's food permit on")).toBeVisible();
  const plans = page.getByRole("region", { name: "Plans and prices" });
  await expect(plans.getByRole("listitem")).toHaveCount(3);
  await expect(plans).toContainText("$65");
  await expect(plans).toContainText("$13 per meal");
  await expect(page.getByText("11:30 am–1:30 pm")).toBeVisible();
  await expect(page.getByText("Mon–Fri")).toBeVisible();
  await expect(page.getByText("Surrey, Delta, Langley (City)")).toBeVisible();
  await expect(page.getByRole("region", { name: "Coming up" }).getByRole("listitem").first()).toContainText(
    "SAMPLE Dal makhani",
  );
  const dishes = page.getByRole("region", { name: "Dishes and allergens" });
  await expect(dishes).toContainText("Contains: Milk, Wheat (gluten)");
  await expect(dishes).toContainText("May contain: Mustard");
  await expect(page.locator("body")).not.toContainText("604");
  await expectAccessible(page);
});

test("kitchens that are not listed have no public page", async ({ request }) => {
  expect((await request.get("/kitchens/sample-vancouver-tiffins")).status()).toBe(404);
  expect((await request.get("/kitchens/no-such-kitchen")).status()).toBe(404);
  expect((await request.get("/kitchens/Bad%20Slug")).status()).toBe(404);
});

test("customers compare kitchens side by side", async ({ page }) => {
  await page.goto("/kitchens");
  await page.getByRole("button", { name: `Compare ${SURREY}` }).click();
  await page.getByRole("button", { name: `Compare ${BURNABY}` }).click();
  const tray = page.getByRole("complementary", { name: "Kitchens to compare" });
  await expect(tray).toContainText("Comparing 2 of 3");
  await tray.getByRole("link", { name: "Compare 2" }).click();
  await expect(page).toHaveURL(/\/kitchens\/compare\?k=/);
  const table = page.getByRole("region", { name: "Comparison" });
  await expect(table.getByRole("columnheader")).toHaveCount(2);
  await expect(table.getByRole("row", { name: /Lowest price per meal/ })).toContainText("Lowest");
  await expect(table.getByRole("row", { name: /Delivery fee/ })).toContainText("Free");
  await expect(table.getByRole("link", { name: `Order from ${SURREY}` })).toHaveAttribute(
    "href",
    "/kitchens/sample-surrey-home-kitchen#plans",
  );
  await expectAccessible(page);
});

test("comparing works without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/kitchens/compare");
  await expect(page.getByText("Pick two or three kitchens below")).toBeVisible();
  await page.getByRole("checkbox", { name: new RegExp(SURREY) }).check();
  await page.getByRole("checkbox", { name: new RegExp(BURNABY) }).check();
  await page.getByRole("button", { name: "Compare selected" }).click();
  await expect(page.getByRole("region", { name: "Comparison" }).getByRole("columnheader")).toHaveCount(2);
  await context.close();
});

test("city pages point to the kitchens that deliver there", async ({ page }) => {
  await page.goto("/tiffin/surrey");
  await page.getByRole("link", { name: /1 kitchen delivers to Surrey/ }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=surrey$/);
  await expect(names(page)).toHaveText([SURREY]);
  await page.goto("/tiffin/chilliwack");
  await expect(page.getByRole("link", { name: /See how it will work/ })).toBeVisible();
});
