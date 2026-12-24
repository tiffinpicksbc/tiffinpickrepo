import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("signed-out visitors cannot open the menu, plans or delivery pages", async ({ page }) => {
  for (const path of ["/kitchen/menu", "/kitchen/plans", "/kitchen/delivery"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/kitchen\/login$/);
  }
});

test("a kitchen sets up delivery, dishes with allergens, the week's menu and plans", async ({ page }) => {
  test.slow();
  const name = `E2E Menu Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await signInWithLink(page, { next: "/kitchen" });
  await page.getByLabel("Kitchen name").fill(name);
  await page.getByLabel("Phone").fill("604 555 0178");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await page.getByRole("button", { name: "Create my kitchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("link", { name: /Menu\s+No dishes yet/ })).toBeVisible();

  // Delivery: mistakes are explained, then saved.
  await page.getByRole("link", { name: /Delivery/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Delivery" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Monday" }).check();
  await page.getByLabel("Monday window ends").fill("11:45");
  await page.getByLabel("Delivery fee ($)").fill("abc");
  await page.getByRole("button", { name: "Save delivery settings" }).click();
  await expect(page.getByText("The window must end at least 30 minutes after it starts.")).toBeVisible();
  await expect(page.getByText("Enter a fee from $0 to $100.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Monday" })).toBeChecked();

  await page.getByLabel("Monday window ends").fill("13:30");
  for (const day of ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
    await page.getByRole("checkbox", { name: day }).check();
  }
  await page.getByRole("checkbox", { name: "Delta" }).check();
  await page.getByLabel("Delivery fee ($)").fill("3.50");
  await page.getByLabel("Most meals per day").fill("30");
  await page.getByRole("button", { name: "Save delivery settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Delivery settings saved." })).toBeVisible();
  await expectAccessible(page);

  const [kitchen] = await sql(
    "select id, delivery_fee_cents, daily_capacity from public.vendors where business_name = $1",
    [name],
  );
  expect(kitchen).toMatchObject({ delivery_fee_cents: 350, daily_capacity: 30 });
  expect(
    await sql("select city from public.vendor_zones where vendor_id = $1 order by city", [kitchen.id]),
  ).toEqual([{ city: "delta" }, { city: "surrey" }]);

  // Closed date.
  const nextYear = `${new Date().getFullYear() + 1}-10-20`;
  await page.getByLabel("Closed on").fill(nextYear);
  await page.getByLabel("Reason").fill("Diwali");
  await page.getByRole("button", { name: "Add closed date" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Diwali" })).toBeVisible();

  // Menu: a dish with an allergen in both lists is refused, then added.
  await page.goto("/kitchen/menu");
  await expect(page.getByText("No dishes yet. Add your first one below.")).toBeVisible();
  const add = page.getByRole("region", { name: "Add a dish" });
  await add.getByLabel("Dish name").fill("Paneer butter masala");
  await add.getByRole("checkbox", { name: "Vegetarian", exact: true }).check();
  await add
    .getByRole("group", { name: "Contains" })
    .getByRole("checkbox", { name: "Milk", exact: true })
    .check();
  await add
    .getByRole("group", { name: /May contain/ })
    .getByRole("checkbox", { name: "Milk", exact: true })
    .check();
  await add.getByRole("button", { name: "Add dish" }).click();
  await expect(add.getByText("An allergen is either in the dish or a cross-contact risk")).toBeVisible();
  await add
    .getByRole("group", { name: /May contain/ })
    .getByRole("checkbox", { name: "Milk", exact: true })
    .uncheck();
  await add
    .getByRole("group", { name: /May contain/ })
    .getByRole("checkbox", { name: "Tree nuts" })
    .check();
  await add.getByRole("button", { name: "Add dish" }).click();
  const dishes = page.getByRole("region", { name: /Your dishes/ });
  await expect(dishes.getByText("Vegetarian · Contains milk · May contain tree nuts")).toBeVisible();

  // This week's menu: tick the dish for the first delivery day shown.
  const week = page.getByRole("region", { name: "This week's menu" });
  const firstDay = week.getByRole("group").first();
  await firstDay.getByRole("checkbox", { name: "Paneer butter masala" }).check();
  await week
    .getByRole("button", { name: /^Save / })
    .first()
    .click();
  await expect(week.getByRole("status").filter({ hasText: "Saved." }).first()).toBeVisible();
  expect(
    await sql("select count(*)::int as n from public.vendor_menu_days where vendor_id = $1", [kitchen.id]),
  ).toEqual([{ n: 1 }]);
  await expectAccessible(page);

  // Plans: a price that is too low is refused, then the plan is added, paused and shown.
  await page.goto("/kitchen/plans");
  const newPlan = page.getByRole("region", { name: "Add a plan" });
  await newPlan.getByLabel("Plan name").fill("Weekday lunch");
  await newPlan.getByLabel("Type").selectOption("weekly");
  await newPlan.getByLabel("Number of meals").fill("5");
  await newPlan.getByLabel("Price for the plan ($)").fill("0.50");
  await newPlan.getByLabel("What is in each meal").fill("Dal, sabzi, 4 rotis, rice");
  await newPlan.getByRole("button", { name: "Add plan" }).click();
  await expect(newPlan.getByText("Enter a price from $1 to $5000")).toBeVisible();
  await expect(newPlan.getByLabel("Type")).toHaveValue("weekly");
  await newPlan.getByLabel("Price for the plan ($)").fill("72.50");
  // Meal styles and the kitchen's protein estimate (founder, 2026-12-24).
  await newPlan.getByRole("checkbox", { name: "High protein" }).check();
  await newPlan.getByLabel(/Protein in each meal/).fill("0");
  await newPlan.getByRole("button", { name: "Add plan" }).click();
  await expect(newPlan.getByText("Enter grams from 1 to 300, or leave it empty.")).toBeVisible();
  await newPlan.getByLabel(/Protein in each meal/).fill("35");
  await newPlan.getByRole("button", { name: "Add plan" }).click();
  const plans = page.getByRole("region", { name: /Your plans/ });
  await expect(plans.getByText("Weekly · 5 meals · $72.50 ($14.50 a meal)")).toBeVisible();
  expect(
    await sql(
      "select styles, protein_grams from public.plans where vendor_id = $1 and name = 'Weekday lunch'",
      [kitchen.id],
    ),
  ).toEqual([{ styles: ["high_protein"], protein_grams: 35 }]);
  await plans.getByText("Weekly · 5 meals").click();
  await plans.getByRole("button", { name: "Pause Weekday lunch" }).click();
  await expect(plans.getByText("(paused)")).toBeVisible();
  await expectAccessible(page);

  // A ready-made plan fills in the form; the kitchen adds only the price.
  await page.getByRole("link", { name: /4 weeks, Mon–Fri/ }).click();
  await expect(newPlan.getByLabel("Plan name")).toHaveValue("4 weeks, Mon–Fri");
  await expect(newPlan.getByLabel("Type")).toHaveValue("monthly");
  await expect(newPlan.getByLabel("Number of meals")).toHaveValue("20");
  await newPlan.getByLabel("Price for the plan ($)").fill("260");
  await newPlan.getByRole("button", { name: "Add plan" }).click();
  await expect(plans.getByText("Monthly · 20 meals · $260 ($13 a meal)")).toBeVisible();
  await expectAccessible(page);

  await page.goto("/kitchen");
  await expect(page.getByRole("link", { name: /Menu\s+1 dish/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Delivery\s+2 cities, 7 days a week/ })).toBeVisible();
});
