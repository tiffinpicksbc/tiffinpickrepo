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
  await expect(page.getByText("Students on waitlist")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Students by postal area" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SAMPLE Surrey Home Kitchen" })).toBeVisible();
  await expectAccessible(page);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export students CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^waitlist_students-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await (await import("node:fs/promises")).readFile((await file.path())!, "utf8");
  expect(csv.split("\r\n")[0]).toMatch(/^created_at,email,first_name,postal_prefix/);
  expect(csv).toContain("sample-student-1@example.invalid");

  const audit = await sql("select action, target_table from public.audit_log where actor_id = $1", [adminId]);
  expect(audit).toEqual([{ action: "export_csv", target_table: "waitlist_students" }]);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
});
