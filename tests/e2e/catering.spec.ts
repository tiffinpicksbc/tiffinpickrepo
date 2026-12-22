import { expect, test } from "@playwright/test";
import { signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

// The kitchen this file lists, so it can be unlisted again: other tests count the listed kitchens.
let listedKitchen: string | null = null;
test.afterEach(async () => {
  if (listedKitchen)
    await sql("update public.vendors set payouts_enabled = false where id = $1", [listedKitchen]);
  listedKitchen = null;
});

/** An event date ten days out (Vancouver), as the date input wants it. */
const eventDate = () =>
  new Date(Date.now() + 10 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });

test("a customer asks for catering, a kitchen quotes without seeing who asked, the customer sees the quote", async ({
  page,
  browser,
}) => {
  // A listed kitchen in Surrey (where the local seed opens ordering) that will switch catering on.
  const kitchenContext = await browser.newContext();
  const kitchenPage = await kitchenContext.newPage();
  const { kitchenId, name } = await signInWithKitchen(kitchenPage);
  listedKitchen = kitchenId;
  await sql(
    `update public.vendors set payouts_enabled = true, stripe_account_id = 'acct_e2e_' || $1 where id = $1`,
    [kitchenId],
  );
  await sql("insert into public.vendor_zones (vendor_id, city) values ($1, 'surrey')", [kitchenId]);
  await sql("insert into public.menu_items (vendor_id, name, diets) values ($1, 'Dal makhani', '{veg}')", [
    kitchenId,
  ]);
  await sql(
    `insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
     values ($1, 'weekly', 'Weekday lunch', 'Dal, sabzi, rotis, rice', 5, 6000)`,
    [kitchenId],
  );

  // The customer asks.
  const customer = await signInWithLink(page, { next: "/account/catering/new" });
  await expect(page.getByRole("heading", { name: "Catering for your event" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Ask kitchens for quotes" }).click();
  await expect(
    page.getByText("Catering is for 10 guests or more.").or(page.getByText("Enter the number of guests.")),
  ).toBeVisible();

  const details = `Graduation party ${Date.now()}, buffet with a sweet`;
  await page.getByLabel("City of the event").selectOption("surrey");
  await page.getByLabel("Guests").fill("40");
  await page.getByLabel("Date").fill(eventDate());
  await page.getByLabel("Food should arrive by").fill("18:00");
  await page.getByRole("checkbox", { name: "Vegetarian", exact: true }).check();
  await page.getByLabel(/Budget for the food/).fill("800");
  await page.getByLabel("About the event").fill(details);
  await page.getByRole("button", { name: "Ask kitchens for quotes" }).click();
  await expect(page.getByText("Request sent.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Catering for 40 guests" })).toBeVisible();
  await expect(page.getByText("No quotes yet.")).toBeVisible();
  const requestUrl = page.url().replace(/\?.*$/, "");

  // The kitchen switches catering on, sees the request without the customer, and quotes.
  await kitchenPage.goto("/kitchen/catering");
  await expect(kitchenPage.getByText("You're not getting catering requests.")).toBeVisible();
  await kitchenPage.getByRole("button", { name: "Get catering requests" }).click();
  await expect(kitchenPage.getByLabel("Free cancellation")).toHaveValue("24");
  await kitchenPage.getByLabel("Free cancellation").selectOption("48");
  await kitchenPage.getByRole("button", { name: "Save", exact: true }).click();
  await expect(kitchenPage.getByLabel("Free cancellation")).toHaveValue("48");
  const item = kitchenPage.getByRole("listitem").filter({ hasText: details });
  await expect(item).toBeVisible();
  await expect(item).toContainText("40 guests");
  await expect(item).toContainText("Budget about $800");
  await expect(kitchenPage.getByText(customer.email)).toHaveCount(0);
  await expectAccessible(kitchenPage);

  await item.getByRole("button", { name: "Send quote" }).click();
  await expect(item.getByText("Enter the price for the food.")).toBeVisible();
  await item.getByLabel("Food (CAD)").fill("720");
  await item.getByLabel(/Delivery \(CAD\)/).fill("40");
  await item
    .getByLabel("Menu")
    .fill("Paneer tikka, dal makhani, jeera rice, butter naan and gulab jamun for 40.");
  await item.getByRole("button", { name: "Send quote" }).click();
  await expect(kitchenPage.getByText("Quote sent. The customer has been emailed.")).toBeVisible();
  await expect(
    kitchenPage.getByRole("region", { name: "Your quotes" }).getByText(/\$760, sent, valid until/),
  ).toBeVisible();

  // The customer sees it and tries to accept; the test site has no Stripe keys, so payment can't start.
  await page.goto(requestUrl);
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
  await expect(page.getByText("$720 for the food and $40 delivery, about $18 a guest.")).toBeVisible();
  await expect(page.getByText(/Paneer tikka, dal makhani/)).toBeVisible();
  await expect(
    page.getByText("Free cancellation up to 2 days before the delivery, for a full refund."),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Name for the delivery").fill("Asha Patel");
  await page.getByLabel("Phone").fill("604 555 0123");
  await page.getByLabel("Event address").fill("12 Test Ave, Surrey");
  await page.getByRole("button", { name: "Accept and pay $760" }).click();
  await expect(page.getByText("Online payment isn't switched on yet.")).toBeVisible();

  // My orders lists the request.
  await page.goto("/account");
  await expect(page.getByRole("link", { name: /40 guests on .+Waiting for quotes/ })).toBeVisible();
  await kitchenContext.close();
});

test("the public catering page explains the flow and leads to the request form", async ({ page }) => {
  await page.goto("/catering");
  await expect(
    page.getByRole("heading", { level: 1, name: "Catering from home kitchens near you" }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Ask for quotes" }).click();
  await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Fcatering%2Fnew/);
});
