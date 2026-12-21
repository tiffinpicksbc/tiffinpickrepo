import { expect, test } from "@playwright/test";

test("customers can filter sample kitchens by city and diet", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("note")).toContainText("made up");
  await expect(page.getByRole("heading", { name: /15 sample kitchens across/ })).toBeVisible();

  await page.getByLabel("Your city").selectOption("surrey");
  await page.getByLabel("Diet", { exact: true }).selectOption("jain");
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page).toHaveURL(/city=surrey&diet=jain/);
  await expect(
    page.getByRole("heading", { name: "1 sample kitchen with Jain meals delivers to Surrey" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "See menu and plans for Fleetwood Veg Tiffin" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fleetwood Veg Tiffin" })).toBeVisible();
  await expect(page.getByText("$11.99")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ordering opens at launch" })).toBeVisible();
});

test("a city with no sample kitchens points people to the waitlist", async ({ page }) => {
  await page.goto("/demo?city=bowen_island");
  await expect(page.getByText("No sample kitchens here yet")).toBeVisible();
});

test("kitchen owners see the onboarding steps and a sample dashboard", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("link", { name: "I run a kitchen" }).click();
  await expect(page).toHaveURL(/\/demo\/kitchen-dashboard$/);
  await expect(page.getByRole("link", { name: "I run a kitchen" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "We check it, then you go live" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Surrey · 5 meals" })).toBeVisible();
});

test("demo pages are kept out of search engines and never say permit checked", async ({ page }) => {
  for (const path of ["/demo", "/demo/kitchen-dashboard", "/demo/kitchens/ladner-lunchbox"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByText(/permit checked/i)).toHaveCount(0);
  }
});

test("unknown sample kitchens are a 404", async ({ request }) => {
  expect((await request.get("/demo/kitchens/not-a-kitchen")).status()).toBe(404);
});
