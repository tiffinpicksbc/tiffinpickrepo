import { expect, type Locator, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, sql } from "./support";

test.beforeEach(resetRateLimits);

/** Opens one of a meal's disclosures: "Out for delivery", "Delivered" or "Not delivered". */
const open = (row: Locator, label: string) =>
  row
    .locator("summary")
    .filter({ hasText: new RegExp(`^${label}`) })
    .click();

// A 1×1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("the prep sheet counts tomorrow's meals by plan, shows the day's menu and prints", async ({ page }) => {
  const { kitchenId } = await signInWithKitchen(page);
  await paidOrder(kitchenId, { status: "active", customer: "Asha Patel", days: [1, 2] });
  await paidOrder(kitchenId, { status: "active", customer: "Bilal Khan", days: [1] });
  await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Chen Li", days: [1] });
  await sql(
    `with dish as (insert into public.menu_items (vendor_id, name, diets, allergens_contains)
                   values ($1, 'Dal makhani', '{veg}', '{milk}') returning id)
     insert into public.vendor_menu_days (vendor_id, served_on, menu_item_id)
     select $1, (now() at time zone 'America/Vancouver')::date + 1, id from dish`,
    [kitchenId],
  );

  await page.goto("/kitchen/prep");
  await expect(page.getByRole("heading", { level: 1, name: /^Prep sheet: / })).toBeVisible();
  const meals = page.getByRole("region", { name: "Meals to cook: 2" });
  await expect(meals.getByRole("row", { name: /Weekday lunch/ })).toContainText("2");
  await expect(meals).toContainText("+1 more if you accept the new order");
  await expect(page.getByRole("region", { name: "Your menu for the day" })).toContainText(
    "Dal makhani · contains milk",
  );
  await expectAccessible(page);

  // The day after has one meal; the picker moves between days.
  await page.getByRole("link", { name: /→$/ }).click();
  await expect(page.getByRole("region", { name: "Meals to cook: 1" })).toBeVisible();

  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "yes");
  });
  await page.getByRole("button", { name: "Print the prep sheet" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print the prep sheet" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Tiffin Picks kitchen portal home" })).toBeHidden();
});

test("a kitchen sends today's meals out, delivers one with a photo and reports one it could not deliver", async ({
  page,
}) => {
  test.slow();
  const { kitchenId } = await signInWithKitchen(page);
  const asha = await paidOrder(kitchenId, {
    status: "active",
    customer: "Asha Patel",
    days: [0, 1],
    address: "456 Fraser Hwy, Surrey",
  });
  const bilal = await paidOrder(kitchenId, {
    status: "active",
    customer: "Bilal Khan",
    city: "delta",
    address: "12 Ladner Trunk Rd, Delta",
    days: [0],
  });
  // Orders not accepted yet are not on the delivery list.
  await paidOrder(kitchenId, { status: "awaiting_kitchen", customer: "Chen Li", days: [0] });

  await page.goto("/kitchen");
  await page.getByRole("link", { name: /Deliveries/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Deliveries: / })).toBeVisible();
  await expect(page.getByText("2 meals at 2 stops, 2 still to deliver.")).toBeVisible();
  await expect(page.getByText("Chen Li")).toHaveCount(0);

  // Grouped by area, with a call link and a map search link.
  const delta = page.getByRole("region", { name: "Delta (1)" });
  const surrey = page.getByRole("region", { name: "Surrey (1)" });
  const ashaRow = surrey.getByRole("listitem").filter({ hasText: "Asha Patel" });
  await expect(ashaRow).toContainText("Notes: Ring the side door");
  await expect(ashaRow.getByRole("link", { name: "Call 604-555-0199" })).toHaveAttribute(
    "href",
    "tel:+16045550199",
  );
  await expect(ashaRow.getByRole("link", { name: /Directions/ })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=456%20Fraser%20Hwy%2C%20Surrey%2C%20BC",
  );
  await expectAccessible(page);

  // Out for delivery: who is delivering is required; the arrival window defaults to the delivery window.
  await open(ashaRow, "Out for delivery");
  await expect(ashaRow.getByLabel("From", { exact: true })).toHaveValue("11:30");
  await expect(ashaRow.getByLabel("To", { exact: true })).toHaveValue("13:30");
  await ashaRow.getByRole("button", { name: "Send out" }).click();
  await expect(ashaRow.getByText("Say who is delivering.")).toBeVisible();
  await ashaRow.getByLabel("Who is delivering?").fill("Raj");
  await ashaRow.getByLabel("From", { exact: true }).fill("12:00");
  await ashaRow.getByLabel("To", { exact: true }).fill("12:30");
  await ashaRow.getByRole("button", { name: "Send out" }).click();
  await expect(ashaRow).toContainText("Raj is on the way");

  // Delivered with a photo: a file that is not a photo is refused first.
  await open(ashaRow, "Delivered");
  await ashaRow
    .getByLabel(/Photo of the drop-off/)
    .setInputFiles({ name: "door.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await ashaRow.getByRole("button", { name: "Mark delivered" }).click();
  await expect(ashaRow.getByText("Please choose a photo")).toBeVisible();
  await ashaRow
    .getByLabel(/Photo of the drop-off/)
    .setInputFiles({ name: "door.png", mimeType: "image/png", buffer: PNG });
  await ashaRow.getByRole("button", { name: "Mark delivered" }).click();
  await expect(ashaRow.getByRole("link", { name: /View photo/ })).toBeVisible();
  await expect(ashaRow).toContainText("by Raj");

  // Not delivered needs a reason.
  const bilalRow = delta.getByRole("listitem").filter({ hasText: "Bilal Khan" });
  await open(bilalRow, "Not delivered");
  await bilalRow.getByRole("button", { name: "Mark not delivered" }).click();
  await expect(bilalRow.getByText("Say what went wrong, in a few words.")).toBeVisible();
  await bilalRow.getByLabel("What went wrong?").fill("Nobody home, phone off");
  await bilalRow.getByRole("button", { name: "Mark not delivered" }).click();
  await expect(bilalRow).toContainText("Not delivered: Nobody home, phone off");
  await expect(page.getByText("2 meals at 2 stops, 0 still to deliver.")).toBeVisible();
  await expectAccessible(page);

  const rows = await sql(
    `select o.status as order_status, d.status, d.courier_name, d.delivered_photo_path, d.failure_reason,
            to_char(d.eta_from at time zone 'America/Vancouver', 'HH24:MI') as eta_from
     from public.deliveries d join public.orders o on o.id = d.order_id
     where d.order_id in ($1, $2) and d.deliver_on = (now() at time zone 'America/Vancouver')::date
     order by o.customer_name`,
    [asha.id, bilal.id],
  );
  expect(rows).toEqual([
    {
      order_status: "active",
      status: "delivered",
      courier_name: "Raj",
      delivered_photo_path: expect.stringMatching(new RegExp(`^${kitchenId}/.+\\.png$`)),
      failure_reason: null,
      eta_from: "12:00",
    },
    {
      order_status: "completed",
      status: "failed",
      courier_name: null,
      delivered_photo_path: null,
      failure_reason: "Nobody home, phone off",
      eta_from: null,
    },
  ]);

  // Tomorrow's meal cannot be sent out yet.
  await page.getByRole("link", { name: /→$/ }).click();
  await expect(page.getByText("You can mark meals out for delivery on the day.")).toBeVisible();
  await expect(page.locator("summary")).toHaveCount(0);
});
