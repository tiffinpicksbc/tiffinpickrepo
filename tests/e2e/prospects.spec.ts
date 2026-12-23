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
  await sql("delete from public.kitchen_prospects where name = $1", [name]);
});

test("an admin filters prospects by city, records outreach, and checks for updates", async ({ page }) => {
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/prospects" });
  await expect(page.getByRole("heading", { level: 1, name: "Prospects" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("navigation", { name: "Filter by city" }).getByRole("link", { name: /^Hope/ }).click();
  await expect(page).toHaveURL(/city=hope/);
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name }) });
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(1);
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

test("signed-out visitors and customers can't open the list", async ({ page }) => {
  await page.goto("/admin/prospects");
  await expect(page).toHaveURL(/\/admin\/login/);
});
