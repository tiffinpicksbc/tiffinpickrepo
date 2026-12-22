import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// Ordering opens one city at a time. The local seed opens Surrey only: the SAMPLE Surrey kitchen also delivers to
// Delta and Langley (City); the SAMPLE Burnaby kitchen delivers nowhere open.

const card = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name }) });

test.afterEach(async () => {
  await sql(
    "update public.service_cities set orders_open = (city = 'surrey'), opened_at = case when city = 'surrey' then coalesce(opened_at, now()) end",
  );
});

test("browse marks cities where ordering is not open yet", async ({ page }) => {
  await page.goto("/kitchens");
  await expect(card(page, "SAMPLE Burnaby Veg Tiffin")).toContainText("Ordering opens soon");
  await expect(card(page, "SAMPLE Surrey Home Kitchen")).not.toContainText("Ordering opens soon");

  await page.goto("/kitchens?city=delta");
  await expect(page.getByRole("status")).toContainText("Ordering opens soon in Delta.");
  await expectAccessible(page);
  await page.goto("/kitchens?city=surrey");
  await expect(page.getByText(/Ordering opens soon/)).toHaveCount(0);

  await page.goto("/kitchens/sample-surrey-home-kitchen");
  await expect(page.getByText("Ordering opens soon in Delta and Langley (City).")).toBeVisible();

  await page.goto("/tiffin/burnaby");
  await expect(page.getByRole("link", { name: /deliver.* to Burnaby/ })).toContainText(
    "Ordering opens soon in Burnaby.",
  );
});

test("an admin opens and closes ordering in a city, and it is logged", async ({ page }) => {
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/cities" });
  await expect(page.getByRole("heading", { level: 1, name: "Cities" })).toBeVisible();
  await expect(page.getByText("Ordering is open in 1 of 29 cities.")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Open ordering in Delta" }).click();
  await expect(page.getByRole("button", { name: "Close ordering in Delta" })).toBeVisible();
  await expect(page.getByText("Ordering is open in 2 of 29 cities.")).toBeVisible();
  await page.goto("/kitchens?city=delta");
  await expect(page.getByText(/Ordering opens soon/)).toHaveCount(0);

  await page.goto("/admin/cities");
  await page.getByRole("button", { name: "Close ordering in Delta" }).click();
  await expect(page.getByRole("button", { name: "Open ordering in Delta" })).toBeVisible();
  const log = await sql(
    "select action from public.audit_log where actor_id = $1 and target_id = 'delta' order by id",
    [id],
  );
  expect(log.map((r) => r.action)).toEqual(["open_city_orders", "close_city_orders"]);
});
