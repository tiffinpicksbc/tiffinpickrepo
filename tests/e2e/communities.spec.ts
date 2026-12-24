import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// Finding customers (founder, 2026-12-23): the admin keeps a list of groups where customers gather.

test("an admin adds a group from a link and records that they posted there", async ({ page }, info) => {
  const link = `https://www.facebook.com/groups/sample-${info.project.name}`;
  const name = `SAMPLE Indian Students ${info.project.name}`;
  await sql("delete from public.customer_communities where name = $1", [name]);
  await signInWithLink(page, { admin: true, next: "/admin/communities" });
  await expect(page.getByRole("heading", { level: 1, name: "Communities" })).toBeVisible();
  await expectAccessible(page);

  const add = page.getByRole("region", { name: "Add a group" });
  await add.getByLabel("Link to the group or page").fill("not a link");
  await add.getByLabel("Group name").fill(name);
  await add.getByRole("button", { name: "Add group" }).click();
  await expect(add.getByText("Paste the full link, starting with https://")).toBeVisible();
  await add.getByLabel("Link to the group or page").fill(link);
  await add.getByLabel("Campus").selectOption("sfu_surrey");
  await add.getByRole("button", { name: "Add group" }).click();
  await expect(add.getByRole("status").filter({ hasText: `Added ${name}.` })).toBeVisible();

  const list = page.getByRole("region", { name: /^Groups/ });
  await expect(list.getByRole("link", { name })).toBeVisible();
  await list.getByLabel(`Status of ${name}`).selectOption("posted");
  await list.getByLabel(`Notes on ${name}`).fill("Posted the launch note");
  await list.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Save" }).click();
  await expect
    .poll(() => sql("select status, city from public.customer_communities where name = $1", [name]))
    .toEqual([{ status: "posted", city: "surrey" }]);

  // Without a search key, Find more says how to search for free.
  await page.getByRole("button", { name: "Find more groups" }).click();
  await expect(page.getByText("Searching isn't set up yet")).toBeVisible();
  await sql("delete from public.customer_communities where name = $1", [name]);
});
