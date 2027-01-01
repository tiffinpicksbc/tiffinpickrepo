import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

// Kitchens not on Tiffin Picks yet (founder, 2026-12-31), from the SAMPLE rows in seed.sql: Guildford Home Tiffin
// delivers to Surrey and Delta, Metrotown Dabba to Burnaby and Vancouver.

test.beforeEach(resetRateLimits);

const SURREY = "SAMPLE Guildford Home Tiffin";

test("visitors see only the kitchens not on Tiffin Picks yet that deliver to their city", async ({
  page,
}) => {
  await page.goto("/kitchens?city=surrey");
  const section = page.getByRole("region", { name: /Not on Tiffin Picks yet/ });
  await expect(section).toBeVisible();
  await expect(section.getByRole("heading", { name: SURREY })).toBeVisible();
  await expect(section.getByText("SAMPLE Metrotown Dabba")).toHaveCount(0);
  await expect(section.getByText("From $14 a day")).toBeVisible();
  // signed out, the phone and website aren't on the page at all (founder: "Phone and website need sign in")
  await expect(section.getByRole("link", { name: /Call/ })).toHaveCount(0);
  expect(await page.content()).not.toContain("604-555-0181");
  await expect(
    section.getByRole("link", { name: "Sign in to see their phone and website" }).first(),
  ).toHaveAttribute("href", "/account/login?next=%2Fkitchens%3Fcity%3Dsurrey");
  // never "permit checked", never an order button
  await expect(section.getByText(/permit checked|verified/i)).toHaveCount(0);
  await expect(section.getByRole("link", { name: /order/i })).toHaveCount(0);
  await expectAccessible(page);

  // a town in Surrey finds it too; a city it doesn't deliver to doesn't
  await page.goto("/kitchens?town=Guildford");
  await expect(page.getByRole("heading", { name: SURREY })).toBeVisible();
  await page.goto("/kitchens?city=richmond");
  await expect(page.getByRole("region", { name: /Not on Tiffin Picks yet/ })).toHaveCount(0);

  // Without Clever Puffin (unreachable), Ask falls back to our own form: sign-in, then back to the kitchen.
  await page.route("https://cleverpuffin.ca/**", (route) => route.abort());
  await page.goto("/kitchens?city=surrey");
  await page.getByRole("button", { name: "Ask them to join Tiffin Picks" }).first().click();
  await expect(page).toHaveURL(/\/account\/login\?next=%2Fsave%3Fkitchen%3Dsample-outside-surrey%26ask%3D1/);
});

test("the save link refuses unknown kitchens and asks visitors to sign in", async ({ page }) => {
  await page.goto("/save?kitchen=not-a-real-kitchen");
  await expect(page.getByRole("heading", { name: "We don't know that kitchen" })).toBeVisible();
  await page.goto("/save?kitchen=Bad%20Key!");
  await expect(page.getByRole("heading", { name: "We don't know that kitchen" })).toBeVisible();
  await page.goto("/save?kitchen=sample-outside-surrey");
  await expect(page.getByRole("heading", { name: "Save this kitchen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to save" })).toHaveAttribute(
    "href",
    "/account/login?next=%2Fsave%3Fkitchen%3Dsample-outside-surrey",
  );
  await expectAccessible(page);
});

test("customers save a kitchen from its link, ask it to join, turn on price alerts and remove it", async ({
  page,
}) => {
  const { id } = await signInWithLink(page, { next: "/save?kitchen=sample-outside-surrey%26ask=1" });
  await expect(page.getByRole("heading", { name: "Your saved kitchen" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toContainText(
    "Thanks for asking them to join",
  );
  await expect(page.getByText("You asked them to join")).toBeVisible();
  await expectAccessible(page);

  await page.goto("/account");
  const saved = page.getByRole("region", { name: "Saved kitchens" });
  await expect(saved.getByRole("heading", { name: SURREY })).toBeVisible();
  const box = saved.getByRole("checkbox", { name: /Email me when a kitchen I saved changes its prices/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await saved.getByRole("button", { name: "Save email choice" }).click();
  await expect(page.getByText("Price alerts are on.")).toBeVisible();
  const [alert] = await sql(
    "select consent_version, consent_text, stopped_at from public.price_alerts where customer_id = $1",
    [id],
  );
  expect(alert).toMatchObject({ consent_version: "2026-12-31", stopped_at: null });
  expect(alert.consent_text).toMatch(/^Email me when a kitchen I saved changes its prices/);

  // the stop link: opening it changes nothing, the button stops them
  const [{ unsubscribe_token: token }] = await sql(
    "select unsubscribe_token from public.price_alerts where customer_id = $1",
    [id],
  );
  await page.goto(`/stop-price-alerts?t=${token}`);
  expect(
    (await sql("select stopped_at from public.price_alerts where customer_id = $1", [id]))[0].stopped_at,
  ).toBeNull();
  await page.getByRole("button", { name: "Stop price alerts" }).click();
  await expect(page.getByText("Done. We won't email you about prices again.")).toBeVisible();

  await page.goto("/account");
  await expect(
    page.getByRole("checkbox", { name: /Email me when a kitchen I saved changes its prices/ }),
  ).not.toBeChecked();
  await page
    .getByRole("region", { name: "Saved kitchens" })
    .getByRole("button", { name: "Remove from saved" })
    .click();
  await expect(page.getByText("Removed from your saved kitchens.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Saved kitchens" }).getByRole("heading", { name: SURREY }),
  ).toHaveCount(0);
});

test("customers save from the kitchens page and come back to it", async ({ page }) => {
  await signInWithLink(page, { next: "/kitchens?city=burnaby" });
  const card = page.locator("#outside-sample-outside-burnaby");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=burnaby&done=saved/);
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(
    page.locator("#outside-sample-outside-burnaby").getByRole("button", { name: "Remove from saved" }),
  ).toBeVisible();
});

test("admins see which kitchens customers asked for, as counts", async ({ page }) => {
  const customer = await signInWithLink(page, { next: "/save?kitchen=sample-outside-burnaby%26ask=1" });
  await expect(page.getByText("You asked them to join")).toBeVisible();
  await page.context().clearCookies();
  await signInWithLink(page, { admin: true, next: "/admin/asked" });
  await expect(page.getByRole("heading", { name: "Asked-for kitchens" })).toBeVisible();
  const row = page.getByRole("row", { name: /SAMPLE Metrotown Dabba/ });
  await expect(row).toBeVisible();
  await expect(page.getByText(customer.email)).toHaveCount(0);
  await expectAccessible(page);
});

// Clever Puffin keeps the one count both sites share; tests answer for it, so no test vote ever reaches it.
test("Ask adds to the shared count from the visitor's browser, with the town, no sign-in needed", async ({
  page,
}) => {
  const sent: { kitchen?: string; town?: string; type?: string | null }[] = [];
  await page.route("https://cleverpuffin.ca/api/tiffin?asked", async (route) => {
    const request = route.request();
    sent.push({ ...JSON.parse(request.postData() ?? "{}"), type: request.headers()["content-type"] ?? null });
    await route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify(
        sent.length === 1 ? { thanks: true } : { error: "You asked for 20 kitchens today." },
      ),
    });
  });
  await page.goto("/kitchens?city=surrey");
  const card = page.locator("#outside-sample-outside-surrey");
  await card.getByRole("button", { name: "Ask them to join Tiffin Picks" }).click();
  await expect(card.getByRole("status")).toContainText("Thanks.");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kitchen: "sample-outside-surrey", town: "Surrey, BC" });
  // remembered in this browser
  await page.reload();
  await expect(
    page.locator("#outside-sample-outside-surrey").getByText("You asked them to join"),
  ).toBeVisible();

  // Clever Puffin's own sentence is shown when it refuses
  await page.goto("/kitchens?city=burnaby");
  const other = page.locator("#outside-sample-outside-burnaby");
  await other.getByRole("button", { name: "Ask them to join Tiffin Picks" }).click();
  await expect(other.getByRole("alert")).toHaveText("You asked for 20 kitchens today.");
  await expectAccessible(page);
});

test("signed in, Ask is also noted on the account", async ({ page }) => {
  await page.route("https://cleverpuffin.ca/api/tiffin?asked", (route) =>
    route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify({ thanks: true }),
    }),
  );
  const { id } = await signInWithLink(page, { next: "/kitchens?city=delta" });
  await page
    .locator("#outside-sample-outside-surrey")
    .getByRole("button", { name: "Ask them to join Tiffin Picks" })
    .click();
  await expect(page.locator("#outside-sample-outside-surrey").getByRole("status")).toContainText("Thanks.");
  await expect
    .poll(
      async () =>
        (
          await sql("select count(*)::int as n from public.outside_kitchen_requests where customer_id = $1", [
            id,
          ])
        )[0].n,
    )
    .toBe(1);
});

test("signed in, the phone and website show", async ({ page }) => {
  await signInWithLink(page, { next: "/kitchens?city=surrey" });
  const section = page.getByRole("region", { name: /Not on Tiffin Picks yet/ });
  await expect(section.getByRole("link", { name: "Call 604-555-0181" })).toHaveAttribute(
    "href",
    "tel:+16045550181",
  );
  await expect(section.getByRole("link", { name: "Sign in to see their phone and website" })).toHaveCount(0);
});

test("the catering page shows them too, worded for events, with the same sign-in rule", async ({ page }) => {
  await page.goto("/catering");
  const section = page.getByRole("region", { name: /Not on Tiffin Picks yet/ });
  await expect(section.getByRole("heading", { name: SURREY })).toBeVisible();
  await expect(section.getByText(/ask whether they cater/)).toBeVisible();
  await expect(section.getByRole("link", { name: /Call/ })).toHaveCount(0);
  await section.getByLabel("Show the ones that deliver to").selectOption("burnaby");
  await section.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/\/catering\?city=burnaby/);
  const narrowed = page.getByRole("region", { name: /Not on Tiffin Picks yet/ });
  await expect(narrowed.getByRole("heading", { name: SURREY })).toHaveCount(0);
  await expect(
    narrowed.getByRole("link", { name: "Sign in to see their phone and website" }).first(),
  ).toHaveAttribute("href", "/account/login?next=%2Fcatering%3Fcity%3Dburnaby");
  await expectAccessible(page);

  await signInWithLink(page, { next: "/catering?city=surrey" });
  await expect(page).toHaveURL(/\/catering\?city=surrey/);
  await expect(
    page
      .getByRole("region", { name: /Not on Tiffin Picks yet/ })
      .getByRole("link", { name: "Call 604-555-0181" }),
  ).toBeVisible();
});
