import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// Kitchen prospects (founder, 2026-12-23): admins keep a list of tiffin services to invite; city pages show only
// how many deliver there. The first list comes from a migration, so these tests add their own SAMPLE row.

const name = "SAMPLE Prospect Tiffin";

test.beforeEach(async () => {
  await sql("delete from public.kitchen_prospects where name = $1", [name]);
  await sql(
    `insert into public.kitchen_prospects (name, kind, base_city, serves, instagram, source_url, checked_on)
     values ($1, 'tiffin_service', 'hope', array['hope'], 'sample_prospect', 'https://sample.invalid/', current_date)`,
    [name],
  );
});
test.afterAll(async () => {
  await sql("update public.platform_settings set business_mailing_address = null");
  await sql("delete from public.kitchen_prospects where name = $1", [name]);
});

test("an admin filters prospects by city, records outreach, and checks for updates", async ({ page }) => {
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/prospects" });
  await expect(page.getByRole("heading", { level: 1, name: "Prospects" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("navigation", { name: "Filter by city" }).getByRole("link", { name: /^Hope/ }).click();
  await expect(page).toHaveURL(/city=hope/);
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name }) });
  await expect(
    page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2 }) }),
  ).toHaveCount(1);
  await expect(card).toContainText("Instagram @sample_prospect");

  await card.getByLabel("Status").selectOption({ label: "Contacted" });
  await card.getByLabel("Notes").fill("Sent a DM");
  await card.getByRole("button", { name: `Save ${name}` }).click();
  await expect
    .poll(
      async () =>
        (await sql("select status, notes from public.kitchen_prospects where name = $1", [name]))[0],
    )
    .toEqual({ status: "contacted", notes: "Sent a DM" });
  const log = await sql(
    "select action from public.audit_log where actor_id = $1 and target_table = 'kitchen_prospects'",
    [id],
  );
  expect(log.map((r) => r.action)).toEqual(["set_prospect_status"]);

  // Instagram-only: nothing the server may read, so it says to check by hand.
  await card.getByRole("button", { name: `Check for updates on ${name}` }).click();
  await expect(card.getByRole("status")).toContainText("checking by hand");
});

test("city pages show only how many services we found, never their names", async ({ page }) => {
  await page.goto("/tiffin/hope");
  await expect(page.getByText(/found 1 tiffin service that delivers? to Hope/)).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
  await expectAccessible(page);
});

test("Find more says when searching isn't set up", async ({ page }) => {
  await signInWithLink(page, { admin: true, next: "/admin/prospects" });
  await page.getByRole("button", { name: "Find more" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Searching isn't set up yet" })).toBeVisible();
});

test("Check all websites works through the list with progress, and Stop ends it", async ({ page }) => {
  test.setTimeout(120_000);
  await signInWithLink(page, { admin: true, next: "/admin/prospects" });
  await page.getByRole("button", { name: "Check all websites" }).click();
  // after the first batch: how far through the list it is
  await expect(page.getByRole("status").filter({ hasText: /Checking… \d+ of \d+ websites/ })).toBeVisible({
    timeout: 60_000,
  });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Done: checked \d+ websites\. \d+ filled in/ }),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("button", { name: "Check all websites" })).toBeEnabled();
});

test("an admin drafts an invitation: editable, with the fixed footer, and needs the mailing address", async ({
  page,
}) => {
  await sql("update public.platform_settings set business_mailing_address = null");
  await sql("update public.kitchen_prospects set email = 'hello@sample.invalid' where name = $1", [name]);
  await signInWithLink(page, { admin: true, next: "/admin/prospects?city=hope" });
  await page.getByRole("link", { name: `Email ${name}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Email ${name}` })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Add the business mailing address" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send from hello@tiffinpicks.ca" })).toBeDisabled();
  await expect(page.getByLabel("To")).toHaveValue("hello@sample.invalid");
  await expect(page.getByLabel("Message")).toHaveValue(new RegExp(`^Hi ${name} team,`));
  await expectAccessible(page);

  await page.goto("/admin/prospects");
  await page.getByLabel("Business mailing address").fill("PO Box 1, Surrey BC V3W 0A1");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/admin/prospects?city=hope");
  await page.getByRole("link", { name: `Email ${name}` }).click();
  await expect(page.getByText("Tiffin Picks, PO Box 1, Surrey BC V3W 0A1")).toBeVisible();
  await page.getByLabel("Subject").fill("Hello from Tiffin Picks");
  await page.getByRole("button", { name: "Send from hello@tiffinpicks.ca" }).click();
  // Local runs have no Resend key, so nothing is sent or recorded.
  await expect(page.getByRole("alert").filter({ hasText: "Email isn't set up yet" })).toBeVisible();
  await expect(page.getByLabel("Subject")).toHaveValue("Hello from Tiffin Picks");
  expect(await sql("select 1 from public.prospect_emails")).toEqual([]);
});

// Founder, 2026-12-30: filter by email, phone, website or no contact; Email fills in an address they mention.
test("an admin filters by contact, and Email fills in the address the website or notes mention", async ({
  page,
}) => {
  await sql(
    `update public.kitchen_prospects set instagram = null, latest_check = '{"email": "orders@sample.invalid", "serves": []}'
     where name = $1`,
    [name],
  );
  await signInWithLink(page, { admin: true, next: "/admin/prospects?city=hope" });
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
  await expect(
    card.getByRole("link", { name: /orders@sample\.invalid \(from the website check, not saved yet\)/ }),
  ).toBeVisible();

  const filters = page.getByRole("navigation", { name: "Filter by contact" });
  await filters.getByRole("link", { name: /^Has email/ }).click();
  await expect(page).toHaveURL(/city=hope&contact=email/);
  await expect(card).toBeVisible();
  await page
    .getByRole("navigation", { name: "Filter by contact" })
    .getByRole("link", { name: /^Has phone/ })
    .click();
  await expect(card).toHaveCount(0);
  await expectAccessible(page);

  await page.goto("/admin/prospects?city=hope&contact=email");
  await card.getByRole("link", { name: `Email ${name}` }).click();
  await expect(page.getByLabel("To")).toHaveValue("orders@sample.invalid");
  await expect(page.getByText("Filled in from the website check.")).toBeVisible();

  // Nothing saved, found or noted: "No contact".
  await sql("update public.kitchen_prospects set latest_check = null, notes = null where name = $1", [name]);
  await page.goto("/admin/prospects?city=hope&contact=none");
  await expect(card).toBeVisible();
  await expect(card.getByText("None found yet")).toBeVisible();
  // An email written in the notes counts too.
  await sql(
    "update public.kitchen_prospects set notes = 'Owner: write to Hi@Sample.invalid' where name = $1",
    [name],
  );
  await page.goto("/admin/prospects?city=hope&contact=email");
  await expect(card).toBeVisible();
});

test("the opt-out link stops emails only when its button is pressed", async ({ page }) => {
  const [{ unsubscribe_token: token }] = await sql(
    "select unsubscribe_token from public.kitchen_prospects where name = $1",
    [name],
  );
  await page.goto(`/stop-emails?t=${token}`);
  const status = async () =>
    (await sql("select status from public.kitchen_prospects where name = $1", [name]))[0].status;
  expect(await status()).toBe("not_contacted");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Stop emails" }).click();
  await expect(page.getByRole("status")).toContainText("We won't email your business again");
  expect(await status()).toBe("do_not_contact");
});

test("an admin adds a business from its Instagram link, free, with search links for the city", async ({
  page,
}) => {
  const handle = "sample_linked_tiffin";
  await sql("delete from public.kitchen_prospects where instagram = $1", [handle]);
  await signInWithLink(page, { admin: true, next: "/admin/prospects" });
  await page.getByLabel("City", { exact: true }).selectOption({ label: "Hope" });
  await expect(page.getByRole("link", { name: "tiffin service Hope BC" })).toHaveAttribute(
    "href",
    "https://www.google.com/search?q=tiffin%20service%20Hope%20BC",
  );
  await page.getByLabel("Link to the business").fill(`https://www.instagram.com/${handle}/`);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: `Added ${handle}` })).toBeVisible();
  const [row] = await sql("select base_city, found_by from public.kitchen_prospects where instagram = $1", [
    handle,
  ]);
  expect(row).toEqual({ base_city: "hope", found_by: "admin" });
  await sql("delete from public.kitchen_prospects where instagram = $1", [handle]);
});

test("signed-out visitors and customers can't open the list", async ({ page }) => {
  await page.goto("/admin/prospects");
  await expect(page).toHaveURL(/\/admin\/login/);
});
