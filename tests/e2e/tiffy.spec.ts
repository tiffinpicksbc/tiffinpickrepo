import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

// Tiffy, our AI helper (founder, 2026-12-24). Workers AI is only connected on the real deploy (Workers Builds), so
// here Tiffy must say it isn't available and leave every page working; what it reads is covered by unit tests.

test.beforeEach(resetRateLimits);

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("a kitchen sees Tiffy on its menu page and is told plainly when Tiffy can't help", async ({ page }) => {
  const name = `E2E Tiffy Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signInWithLink(page, { next: "/kitchen" });
  await page.getByLabel("Kitchen name").fill(name);
  await page.getByLabel("Phone").fill("604 555 0179");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await page.getByRole("button", { name: "Create my kitchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.goto("/kitchen/menu");
  await expect(page.getByRole("heading", { name: "Add dishes from a photo with Tiffy" })).toBeVisible();
  await expect(page.getByText(/Tiffy can make mistakes, especially with allergens/)).toBeVisible();
  await expectAccessible(page);

  await page.locator("#menu-photo").setInputFiles({ name: "menu.png", mimeType: "image/png", buffer: PNG });
  await expect(
    page.getByRole("alert").filter({ hasText: "Tiffy isn't available here right now." }),
  ).toBeVisible();
  // Nothing was booked against the free allowance, and the kitchen can still add dishes by hand.
  expect(await sql("select count(*)::int as n from public.tiffy_usage")).toEqual([{ n: 0 }]);
  await expect(page.getByRole("button", { name: "Add dish" })).toBeVisible();

  // Describing dishes in their own language goes the same way.
  await page.getByText(/No printed menu\? Tell Tiffy about your dishes/).click();
  await page.getByLabel(/Write in Punjabi, Hindi, Gujarati/).fill("ਰਾਜਮਾਹ ਚੌਲ, ਘਰ ਵਰਗੇ");
  await page.getByRole("button", { name: "Write my dishes in English" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Tiffy isn't available here right now." }),
  ).toBeVisible();

  // The page can be read in Punjabi, Hindi or Gujarati; the orders page, with customers' details, can't.
  await page.getByRole("button", { name: /ਪੰਜਾਬੀ/ }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Tiffy isn't available here right now." }),
  ).toBeVisible();
  await page.goto("/kitchen/orders");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Read this page in")).toHaveCount(0);
});

test("an admin switches Tiffy off and sets its daily limit, and it is logged", async ({ page }) => {
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/tiffy" });
  await expect(page.getByRole("heading", { level: 1, name: "Tiffy" })).toBeVisible();
  await expect(page.getByText(/of 6,000 used/)).toBeVisible();
  await expectAccessible(page);

  try {
    await page.getByRole("radio", { name: "Off" }).check();
    await page.getByLabel("Daily limit").fill("4000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/of 4,000 used\. Tiffy is switched off\./)).toBeVisible();
    expect(
      await sql(
        "select count(*)::int as n from public.audit_log where actor_id = $1 and action = 'set_tiffy_settings'",
        [id],
      ),
    ).toEqual([{ n: 1 }]);
  } finally {
    await sql("update public.platform_settings set tiffy_on = true, tiffy_daily_neurons = 6000 where true");
  }
});

test("kitchens and customers can't open the Tiffy admin page", async ({ page }) => {
  await signInWithLink(page, { next: "/admin/tiffy" });
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("a visitor tells Tiffy what they want and lands on matching filters", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Or tell Tiffy what you want")
    .fill("Vegetarian tiffin in Surrey, no nuts, under $16");
  await page.getByRole("button", { name: "Ask Tiffy" }).click();
  await expect(page).toHaveURL(/\/kitchens\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("city")).toBe("surrey");
  expect(url.searchParams.getAll("diet")).toEqual(["veg"]);
  expect(url.searchParams.getAll("avoid")).toEqual(["peanuts", "tree_nuts"]);
  expect(url.searchParams.get("max")).toBe("1600");
  // Locally there is no Workers AI, so plain word matching answers.
  await expect(
    page.getByRole("status").filter({ hasText: "We set these filters from what you wrote." }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.goto("/");
  await page.getByLabel("Or tell Tiffy what you want").fill("something nice please");
  await page.getByRole("button", { name: "Ask Tiffy" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "We couldn't tell what you're after" }),
  ).toBeVisible();
});

test("a listed kitchen's page shows Tiffy's review summary, marked as Tiffy's", async ({ page }) => {
  const [{ slug, id }] = await sql(
    "select v.slug, v.id from public.live_kitchens() k join public.vendors v on v.slug = k.slug order by v.slug limit 1",
  );
  await sql(
    `insert into public.kitchen_review_summaries (vendor_id, summary, review_count, latest_review_at)
     values ($1, 'Customers like the dal and the portions, though a few say it came late.', 4, now())
     on conflict (vendor_id) do update set summary = excluded.summary`,
    [id],
  );
  try {
    await page.goto(`/kitchens/${slug}`);
    await expect(
      page.getByText("Customers like the dal and the portions, though a few say it came late."),
    ).toBeVisible();
    await expect(page.getByText(/Summary by Tiffy, our AI helper, from 4 written reviews/)).toBeVisible();
  } finally {
    await sql("delete from public.kitchen_review_summaries where vendor_id = $1", [id]);
  }
});

test("an admin asks Tiffy for a personal opening and gets the standard one when Tiffy can't help", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Admin page; runs once");
  const name = `E2E Tiffy Prospect ${Date.now()}`;
  const [{ id }] = await sql(
    `insert into public.kitchen_prospects (name, kind, base_city, serves, email, source_url, checked_on)
     values ($1, 'tiffin_service', 'surrey', '{surrey}', 'orders@example.invalid', 'https://example.invalid', current_date)
     returning id`,
    [name],
  );
  try {
    await signInWithLink(page, { admin: true, next: `/admin/prospects/${id}/email` });
    await page.getByRole("link", { name: "Draft a personal opening with Tiffy" }).click();
    await expect(page.getByRole("status").filter({ hasText: "This is the standard opening." })).toBeVisible();
    await expect(page.getByLabel("Message")).toHaveValue(
      /We came across .* online and would love to have you on it\./,
    );
    await expectAccessible(page);
  } finally {
    await sql("delete from public.kitchen_prospects where id = $1", [id]);
  }
});
