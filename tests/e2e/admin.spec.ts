import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, formAlert, service, sql, uniqueEmail } from "./support";

/** Creates a user with the given role and signs the browser in with a magic-link token. */
async function signInAs(page: Page, role: "admin" | "customer") {
  const email = uniqueEmail(role);
  const admin = service().auth.admin;
  const { data: created, error } = await admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  if (role === "admin")
    await sql("update public.profiles set role = 'admin' where id = $1", [created.user.id]);
  const { data: link, error: linkError } = await admin.generateLink({ type: "magiclink", email });
  if (linkError) throw linkError;
  await page.goto(`/auth/confirm?token_hash=${link.properties.hashed_token}&type=magiclink&next=/admin`);
  return created.user.id;
}

test("unauthenticated visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
});

test("export URLs return 404 when signed out", async ({ request }) => {
  expect((await request.get("/admin/export/students")).status()).toBe(404);
});

test("a signed-in non-admin is refused", async ({ page }) => {
  await signInAs(page, "customer");
  await expect(page).toHaveURL(/error=not-admin/);
  await expect(formAlert(page)).toContainText("does not have admin access");
  expect((await page.request.get("/admin/export/students")).status()).toBe(404);
});

test("a bad sign-in link shows an error", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=nope&type=magiclink");
  await expect(formAlert(page)).toContainText("invalid or has expired");
});

test("admin sees demand, exports CSV and the export is audited", async ({ page }) => {
  const adminId = await signInAs(page, "admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Waitlist demand" })).toBeVisible();
  await expect(page.getByText("Customers on waitlist")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Customers by city" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SAMPLE Surrey Home Kitchen" })).toBeVisible();
  await expectAccessible(page);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export customers CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^waitlist_students-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await (await import("node:fs/promises")).readFile((await file.path())!, "utf8");
  expect(csv.split("\r\n")[0]).toMatch(/^created_at,email,city,town,campus,diets,/);
  expect(csv).toContain("sample-student-1@example.invalid");

  const audit = await sql("select action, target_table from public.audit_log where actor_id = $1", [adminId]);
  expect(audit).toEqual([{ action: "export_csv", target_table: "waitlist_students" }]);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test.describe("commission and payouts", () => {
  /** A kitchen of its own per test, so parallel runs never edit the same row. */
  async function createKitchen(name: string) {
    const { data, error } = await service().auth.admin.createUser({ email: uniqueEmail("kitchen") });
    if (error) throw error;
    const rows = await sql(
      `insert into public.vendors (owner_id, business_name, base_city, phone, status)
       values ($1, $2, 'surrey', '+16045550123', 'submitted') returning id`,
      [data.user.id, name],
    );
    return rows[0].id as string;
  }

  test("admins see the 15% default and set a kitchen's own rate and payout day", async ({ page }) => {
    const name = `Test Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const kitchenId = await createKitchen(name);
    const adminId = await signInAs(page, "admin");

    await page.getByRole("link", { name: "Terms and rules" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Terms and rules" })).toBeVisible();
    await expect(page.getByLabel("Default commission (%)")).toHaveValue("15");
    await expectAccessible(page);

    // Out-of-range defaults are refused and nothing is saved.
    await page.getByLabel("Default commission (%)").fill("60");
    await page.getByRole("button", { name: "Save defaults" }).click();
    await expect(page.getByText("Enter a percentage from 0 to 50")).toBeVisible();

    // Order rules: out-of-range values are refused; saving keeps the same values (other tests depend on them).
    await page.getByLabel("Changes close (hours before a delivery)").fill("100");
    await page.getByRole("button", { name: "Save order rules" }).click();
    await expect(page.getByText("Enter 1 to 72 hours.")).toBeVisible();
    await page.getByLabel("Changes close (hours before a delivery)").fill("12");
    await page.getByRole("button", { name: "Save order rules" }).click();
    await expect(page.getByText("Order rules saved. They apply from now on.")).toBeVisible();

    await page.getByRole("link", { name: `Edit terms for ${name}` }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await page.getByLabel("Commission (%)").fill("12.5");
    await page.getByLabel("Payout day").selectOption({ label: "Friday" });
    await page.getByLabel("Why these terms?").fill("Launch offer");
    // Protections: a smaller reserve and no daily limit for this kitchen; out-of-range values are refused.
    await page.getByLabel("First payout delay (days)").fill("90");
    await page.getByRole("button", { name: "Save kitchen terms" }).click();
    await expect(page.getByText("Enter a number of days from 0 to 60.")).toBeVisible();
    await page.getByLabel("First payout delay (days)").fill("");
    await page.getByLabel("Reserve held back (%)").fill("5");
    await page.getByLabel("Daily order limit while new").fill("0");
    await page.getByRole("button", { name: "Save kitchen terms" }).click();
    await expect(page.getByRole("status")).toHaveText("Kitchen terms saved.");
    await expectAccessible(page);

    await page.getByRole("link", { name: "← Terms and rules" }).click();
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row).toContainText("12.5%");
    await expect(row).toContainText("Weekly on Friday");
    await expect(row).toContainText("Launch offer");

    const audit = await sql(
      "select metadata from public.audit_log where actor_id = $1 and action = 'update_kitchen_terms' and target_id = $2",
      [adminId, kitchenId],
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].metadata.after).toMatchObject({
      commission_bps: 1250,
      payout_weekday: 5,
      reserve_bps: 500,
      first_payout_delay_days: null,
      new_kitchen_daily_order_limit: 0,
    });

    // Clearing the field puts the kitchen back on the default.
    await page.getByRole("link", { name: `Edit terms for ${name}` }).click();
    await expect(page.getByLabel("Commission (%)")).toHaveValue("12.5");
    await page.getByLabel("Commission (%)").fill("");
    await page.getByRole("button", { name: "Save kitchen terms" }).click();
    await expect
      .poll(
        async () => (await sql("select commission_bps from public.vendors where id = $1", [kitchenId]))[0],
      )
      .toEqual({ commission_bps: null });
  });

  test("non-admins cannot open the terms pages", async ({ page }) => {
    await signInAs(page, "customer");
    await page.goto("/admin/terms");
    await expect(page).toHaveURL(/error=not-admin/);
  });
});

test("admin sees what a kitchen lists: delivery, dishes with allergens, plans", async ({ page }) => {
  await signInAs(page, "admin");
  const [{ id }] = await sql(
    "select id from public.vendors where business_name = 'SAMPLE Surrey Home Kitchen'",
  );
  await page.goto(`/admin/kitchens/${id}`);
  const listing = page.getByRole("region", { name: "Menu, plans and delivery" });
  await expect(listing).toContainText("Mon 11:30–13:30");
  await expect(listing).toContainText("$3 delivery · $0 minimum · up to 40 meals a day");
  await expect(listing).toContainText("SAMPLE Dal makhani · Vegetarian · contains milk");
  await expect(listing).toContainText("SAMPLE Weekday lunch · Weekly · 5 meals · $65");
  await expectAccessible(page);
});
