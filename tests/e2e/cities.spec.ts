import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// Ordering opens by itself where a listed kitchen delivers (founder, 2026-12-24), unless an admin pauses the city.
// The local seed pauses every city but Surrey: the SAMPLE Surrey kitchen also delivers to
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

test("an admin pauses and resumes ordering in a city, and it is logged", async ({ page }) => {
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/cities" });
  await expect(page.getByRole("heading", { level: 1, name: "Cities" })).toBeVisible();
  await expect(page.getByText(/^Ordering is paused in \d+ of \d+ cities\.$/)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Resume ordering in Delta" }).click();
  await expect(page.getByRole("button", { name: "Pause ordering in Delta" })).toBeVisible();
  await page.goto("/kitchens?city=delta");
  await expect(page.getByText(/Ordering opens soon/)).toHaveCount(0);

  await page.goto("/admin/cities");
  await page.getByRole("button", { name: "Pause ordering in Delta" }).click();
  await expect(page.getByRole("button", { name: "Resume ordering in Delta" })).toBeVisible();
  const log = await sql(
    "select action from public.audit_log where actor_id = $1 and target_id = 'delta' order by id",
    [id],
  );
  expect(log.map((r) => r.action)).toEqual(["open_city_orders", "close_city_orders"]);
});

test("admins add a city: it gets a page and shows in every city list, with ordering on", async ({ page }) => {
  // Cities can't be removed, so each run adds its own.
  const name = `Testville ${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await signInWithLink(page, { admin: true, next: "/admin/cities" });
  await expect(page.getByRole("heading", { level: 2, name: "Add a city" })).toBeVisible();

  await page.getByRole("button", { name: "Add city" }).click();
  await expect(page.getByText("Enter the city's name.")).toBeVisible();

  await page.getByLabel("City name").fill("Surrey");
  await page.getByLabel("Region").selectOption({ label: "Metro Vancouver" });
  await page.getByLabel("Food permits from").selectOption({ label: "Fraser Health" });
  await page.getByRole("button", { name: "Add city" }).click();
  await expect(page.getByText("Surrey is already on the list.")).toBeVisible();

  // Picked from the place list (founder, 2026-12-29): a neighbourhood of a city we serve is refused, and a name the
  // list doesn't have needs "Are you sure?".
  await page.getByLabel("City name").fill("Newton");
  await page.getByRole("button", { name: "Add city" }).click();
  await expect(page.getByText(/Newton is part of Surrey/)).toBeVisible();

  await page.getByLabel("City name").fill(name);
  await page.getByRole("button", { name: "Add city" }).click();
  await expect(page.getByText("Are you sure?")).toBeVisible();
  await expect(page.getByText(`"${name}" isn't on our list`)).toBeVisible();
  await expect(page.getByRole("button", { name: `Pause ordering in ${name}` })).toHaveCount(0);
  await page.getByRole("checkbox", { name: `Yes, ${name} is a real place we should serve` }).check();
  await page.getByRole("button", { name: "Add city" }).click();
  await expect(page.getByText(`${name} added.`)).toBeVisible();
  await expect(page.getByRole("button", { name: `Pause ordering in ${name}` })).toBeVisible();
  await expectAccessible(page);
  // A made-up town isn't on the map, so "Use my location" can't know it until an admin finds it.
  await expect(page.getByRole("button", { name: `Find on the map: ${name}` })).toBeVisible();

  await page.goto(`/tiffin/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await page.goto("/vendors");
  await page.getByLabel("Where is your kitchen?").selectOption({ label: name });
  await expect(page.getByText(`Food permits for ${name} come from Fraser Health.`)).toBeVisible();
});

test("use my location knows a city an admin added, from its map centre", async ({ page, context }) => {
  const name = `Mapville ${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
  const city = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  // Past Hope, farther than 25 km from every built-in city. Nothing points at these cities, so each run removes its own.
  await sql("delete from public.service_cities where city like 'mapville_%'");
  await sql(
    `insert into public.service_cities (city, built_in, label, region, health_authority, centre_lat, centre_lng)
     values ($1, false, $2, 'fraser_valley', 'fraser', 49.75, -121.45)`,
    [city, name],
  );
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 49.751, longitude: -121.451 });
  await page.goto("/kitchens", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(new RegExp(`city=${city}`));
  await expect(page.getByLabel("Your city")).toHaveValue(city);
  await expect(page).not.toHaveURL(/min=|max=/);
  await sql("delete from public.service_cities where city = $1", [city]);
});
