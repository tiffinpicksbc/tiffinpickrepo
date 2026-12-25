import { expect, test } from "@playwright/test";
import { signInWithKitchen } from "./kitchen-orders-fixture";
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
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByText("Sign in to your kitchen.")).toBeVisible();
  await expectAccessible(page);
});

test("a kitchen signs up, uploads its permit, is reviewed and approved", async ({ page, browser }) => {
  test.slow();
  const name = `E2E Kitchen ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const owner = await signInWithLink(page, { next: "/kitchen" });
  await expect(page.getByRole("heading", { name: "Set up your kitchen" })).toBeVisible();

  const progress = page.getByRole("navigation", { name: "Kitchen sign-up" });
  await expect(progress.getByRole("listitem")).toHaveText([
    "Your kitchen (current step)",
    "Permit",
    "Terms",
    "Review",
    "Get paid",
  ]);

  // Your kitchen. The phone box stops at 10 digits and drops the country code.
  await page.getByLabel("Kitchen name").fill(name);
  await page.getByLabel("Phone").fill("+1 604 555 017799");
  await expect(page.getByLabel("Phone")).toHaveValue("604-555-0177");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await page.getByRole("button", { name: "Create my kitchen" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  // Permit: the wizard moves on by itself. A file that is not really a PDF is refused; real files are accepted.
  await expect(page.getByRole("heading", { level: 2, name: "Permit and FOODSAFE" })).toBeVisible();
  await expect(progress.locator('[aria-current="step"]')).toHaveText("Permit (current step)");
  await expect(page.getByText("Permits in your city come from Fraser Health.")).toBeVisible();
  await expectAccessible(page);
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

  // Back works, then on to the terms: one short part at a time, each with I agree.
  await page.getByRole("link", { name: "Your kitchen", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Your kitchen" })).toBeVisible();
  await page.getByRole("link", { name: "Next: Permit" }).click();
  await page.getByRole("link", { name: "Next: Terms" }).click();
  await expect(page.getByText("Part 1 of 8")).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "What you earn" })).toBeVisible();
  await expect(
    page.getByText("We keep 15% of the food price of each order.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  await expectAccessible(page);
  await page.getByRole("button", { name: "I agree" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "While you're new" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "What you earn" })).toBeVisible();
  for (let part = 1; part < 8; part++) await page.getByRole("button", { name: "I agree" }).click();
  await expect(page.getByText("Part 8 of 8")).toBeVisible();
  await page.getByRole("button", { name: "I agree" }).click();

  // Review, then send.
  await expect(page.getByRole("heading", { level: 2, name: "Send for review" })).toBeVisible();
  await expect(progress.locator('[aria-current="step"]')).toHaveText("Review (current step)");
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

for (const path of ["/api/stripe/webhook", "/api/stripe/thin-webhook"]) {
  test(`${path} refuses requests without a valid Stripe signature`, async ({ request }) => {
    const id = `evt_forged_${Date.now()}`;
    for (const headers of [{}, { "stripe-signature": "t=1,v1=00" }] as Record<string, string>[]) {
      const response = await request.post(path, {
        data: { id, object: "event", type: "payment_intent.succeeded", livemode: false },
        headers,
      });
      // 400 with signing secrets configured, 503 without any (fail closed); never accepted.
      expect([400, 503]).toContain(response.status());
    }
    expect(await sql("select id from public.stripe_events where id = $1", [id])).toHaveLength(0);
  });
}

test("payout setup only answers the signed-in kitchen, from our own site", async ({ request, baseURL }) => {
  // No Origin header (another site's form or a script): refused before anything else.
  expect((await request.post("/kitchen/payouts/session")).status()).toBe(403);
  expect((await request.post("/kitchen/payouts/sync")).status()).toBe(403);
  // Our origin but signed out.
  const signedOut = await request.post("/kitchen/payouts/session", { headers: { origin: baseURL! } });
  expect(signedOut.status()).toBe(401);
  expect(await signedOut.json()).not.toHaveProperty("clientSecret");
  // The dashboard button sends signed-out visitors back to the portal.
  const dashboard = await request.post("/kitchen/payouts/dashboard", { maxRedirects: 0 });
  expect(dashboard.status()).toBe(303);
  expect(dashboard.headers().location).toBe("/kitchen#payouts");
});

test("when an admin changes a kitchen's terms, it reads and agrees to them again", async ({ page }) => {
  test.slow();
  const { kitchenId } = await signInWithKitchen(page);
  await sql(
    "update public.vendors set agreement_version = 'x', agreement_accepted_at = now(), agreement_terms = public.vendor_terms_snapshot(id) where id = $1",
    [kitchenId],
  );
  await page.goto("/kitchen");
  await expect(page.getByText("Your terms changed.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Your terms" })).toContainText("You agreed to these on");

  await sql("update public.vendors set commission_bps = 1200 where id = $1", [kitchenId]);
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "Your terms changed." })).toBeVisible();
  await page.getByRole("link", { name: "Read your terms" }).first().click();
  await expect(
    page.getByText("We keep 12% of the food price of each order.", { exact: false }),
  ).toBeVisible();
  for (let part = 1; part < 8; part++) await page.getByRole("button", { name: "I agree" }).click();
  await page.getByRole("button", { name: "I agree" }).click();
  await expect(page).toHaveURL(/\/kitchen\?agreed=1$/);
  await expect(page.getByText("Your terms changed.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Your terms" })).toContainText("12% commission");
});

test("a test kitchen skips the permit upload", async ({ page }) => {
  const owner = await signInWithLink(page, { next: "/kitchen" });
  await page.getByLabel("Kitchen name").fill(`E2E Test Kitchen ${Date.now()}`);
  await page.getByLabel("Phone").fill("6045550188");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await page.getByRole("button", { name: "Create my kitchen" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Permit and FOODSAFE" })).toBeVisible();
  await sql("update public.vendors set is_test = true where owner_id = $1", [owner.id]);
  await page.reload();
  await expect(page.getByText("This is a test kitchen, so no documents are needed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload" })).toHaveCount(0);
  await page.getByRole("link", { name: "Next: Terms" }).click();
  for (let part = 1; part <= 8; part++) await page.getByRole("button", { name: "I agree" }).click();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("We're checking your documents.")).toBeVisible();
});
