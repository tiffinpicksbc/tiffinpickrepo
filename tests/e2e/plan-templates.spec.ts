import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// Plan templates (founder, 2026-12-23): the founder makes ready-made plans in admin for every kitchen.

const name = (project: string) => `SAMPLE Lunch box ${project}`;

test("an admin adds a plan template, changes it and hides it from kitchens", async ({ page }, info) => {
  const tpl = name(info.project.name);
  await sql("delete from public.plan_templates where name like $1", [`${tpl}%`]);
  await signInWithLink(page, { admin: true, next: "/admin/plan-templates" });
  await expect(page.getByRole("heading", { level: 1, name: "Plan templates" })).toBeVisible();

  const add = page.getByRole("region", { name: "Add a template" });
  await add.getByLabel("Template name").fill(tpl);
  await add.getByLabel("Type").selectOption("monthly");
  await add.getByLabel("Number of meals").fill("70");
  await add.getByLabel("What is in each meal").fill("Rajma, rice and 3 rotis");
  await add.getByRole("button", { name: "Add template" }).click();
  await expect(add.getByText("Enter the number of meals, from 1 to 62.")).toBeVisible();
  await add.getByLabel("Number of meals").fill("22");
  await add.getByRole("button", { name: "Add template" }).click();
  await expect(add.getByRole("status").filter({ hasText: "Template added" })).toBeVisible();
  await expectAccessible(page);

  const list = page.getByRole("region", { name: /^Templates/ });
  await list.getByText(tpl, { exact: true }).click();
  await list.getByRole("button", { name: `Hide ${tpl} from kitchens` }).click();
  await expect(list.getByText("(hidden)")).toBeVisible();
  expect(await sql("select meals, active from public.plan_templates where name = $1", [tpl])).toEqual([
    { meals: 22, active: false },
  ]);
  await sql("delete from public.plan_templates where name = $1", [tpl]);
});
