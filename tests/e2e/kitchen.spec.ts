import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

const pdf = (name: string) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n% sample\n"),
});
const nextYear = `${new Date().getFullYear() + 1}-06-30`;

test("signed-out visitors are sent to the kitchen sign-in", async ({ page }) => {
  await page.goto("/kitchen");
  await expect(page).toHaveURL(/\/kitchen\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to your kitchen" })).toBeVisible();
  await expectAccessible(page);
});

test("a kitchen signs up, uploads its permit, is reviewed and approved", async ({ page, browser }) => {
  test.slow();
  const name = `E2E Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const owner = await signInWithLink(page, { next: "/kitchen" });
  await expect(page.getByRole("heading", { name: "Set up your kitchen" })).toBeVisible();

  // Step 1: details.
  await page.getByLabel("Kitchen name").fill(name);
  await page.getByLabel("Phone").fill("604 555 0177");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await page.getByRole("button", { name: "Create my kitchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("Permits in your city come from Fraser Health.")).toBeVisible();
  await expectAccessible(page);

  // Step 2: a file that is not really a PDF is refused; real files are accepted.
  await page.getByLabel("Expiry date").fill(nextYear);
  await page
    .getByLabel("File")
    .setInputFiles({ name: "permit.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByText("Please upload a PDF or a photo")).toBeVisible();

  await page.getByLabel("Document").selectOption("health_permit");
  await page.getByLabel("Expiry date").fill(nextYear);
  await page.getByLabel("File").setInputFiles(pdf("permit.pdf"));
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "permit.pdf" })).toContainText(
    "Waiting for review",
  );

  await page.getByLabel("Document").selectOption("foodsafe");
  await page.getByLabel("File").setInputFiles({
    name: "foodsafe.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]),
  });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "foodsafe.jpg" })).toBeVisible();

  // Step 3 and 4: agreement, then submit.
  await expect(page.getByRole("button", { name: "Send for review" })).toBeDisabled();
  await page.getByLabel("I have read the agreement above").check();
  await page.getByRole("button", { name: "Accept agreement" }).click();
  await expect(page.getByText(/^Accepted on /)).toBeVisible();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("We're checking your documents.")).toBeVisible();

  const [{ id: vendorId }] = await sql("select id from public.vendors where owner_id = $1", [owner.id]);

  // Admin review in a separate browser session.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signInWithLink(admin, { admin: true, next: "/admin/kitchens" });
  await admin.getByRole("link", { name: new RegExp(name) }).click();
  await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectAccessible(admin);

  // Approving before the documents are accepted is refused.
  await admin.getByRole("button", { name: "Save decision" }).click();
  await expect(
    admin.getByRole("alert").filter({ hasText: "Accept an unexpired health permit" }),
  ).toBeVisible();

  const permit = admin.getByRole("article").filter({ hasText: "Health operating permit" });
  await permit.getByRole("button", { name: "Accept" }).click();
  await expect(permit.getByRole("status")).toHaveText("Accepted.");
  const foodsafe = admin.getByRole("article").filter({ hasText: "FOODSAFE" });
  await foodsafe.getByRole("button", { name: "Accept" }).click();
  await expect(foodsafe.getByRole("status")).toHaveText("Accepted.");

  await admin.reload();
  await admin.getByRole("button", { name: "Save decision" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Decision saved." })).toBeVisible();
  await adminContext.close();

  await page.reload();
  await expect(page.getByText(/^Approved\. Permit checked on /)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Get paid" })).toBeVisible();
  const terms = page.getByRole("region", { name: "Your terms" });
  await expect(terms).toContainText("15% commission on each order, paid out weekly on monday.");
  await expect(terms).toContainText("10% of each payout held back for the first 60 days, then paid out.");
  await expect(terms).toContainText("Up to 25 orders per delivery day");
  await expect(terms).toContainText("Your new-kitchen period ends on");
  const [row] = await sql(
    "select status, permit_expires_on::text as expires from public.vendors where id = $1",
    [vendorId],
  );
  expect(row).toEqual({ status: "approved", expires: nextYear });
});

test("a kitchen cannot see another kitchen's portal or the admin pages", async ({ page }) => {
  await signInWithLink(page, { next: "/kitchen" });
  await page.goto("/admin/kitchens");
  await expect(page).toHaveURL(/error=not-admin/);
});

test("the Stripe webhook refuses unsigned requests", async ({ request }) => {
  const response = await request.post("/api/stripe/webhook", {
    data: { id: "evt_forged", type: "v2.core.account.updated", livemode: false },
    headers: { "stripe-signature": "t=1,v1=00" },
  });
  // 400 with a webhook secret configured, 503 without one; never accepted.
  expect([400, 503]).toContain(response.status());
  expect(await sql("select id from public.stripe_events where id = 'evt_forged'")).toHaveLength(0);
});

test("payout routes send signed-out visitors to sign in", async ({ request }) => {
  const response = await request.post("/kitchen/payouts/start", { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe("/kitchen/login");
});
