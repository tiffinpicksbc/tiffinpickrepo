import { expect, test } from "@playwright/test";
import { paidOrder, signInWithKitchen } from "./kitchen-orders-fixture";
import { expectAccessible, service, sql } from "./support";

// Founder, 2026-12-25: a kitchen's own link and QR code (5% on its own customers), "I already knew this customer"
// within 14 days with the customer's one-tap confirmation.

test("a kitchen shares its own link and QR code", async ({ page, browser }) => {
  const { kitchenId } = await signInWithKitchen(page);
  await page.goto("/kitchen");
  await page.getByRole("link", { name: /Invite customers/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Invite your customers" })).toBeVisible();
  await expect(page.getByRole("img", { name: /QR code for E2E Orders Kitchen/ })).toBeVisible();
  const rates = page.getByRole("region", { name: "What you pay" });
  await expect(rates).toContainText("Customers who join through your link: 5% commission on the food");
  await expect(rates).toContainText("15% for their first 2 months with you, then 10%");
  await expectAccessible(page);

  const url = await page.getByText(/\/k\/[A-Z0-9]{8}$/).textContent();
  const code = url!.split("/k/")[1];
  const [{ invite_code }] = await sql("select invite_code from public.vendors where id = $1", [kitchenId]);
  expect(code).toBe(invite_code);

  // A visitor following it: remembered for 30 days; the kitchen isn't listed yet, so sign-up opens.
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/k/${code}`);
  await expect(visitorPage).toHaveURL(/\/signup/);
  const cookie = (await visitor.cookies()).find((c) => c.name === "tp_kitchen");
  expect(cookie?.value).toBe(code);
  expect(cookie!.expires * 1000 - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
  await visitor.close();
});

test("a kitchen says it already knew a customer, and the customer confirms", async ({ page, browser }) => {
  const { kitchenId, name } = await signInWithKitchen(page);
  const order = await paidOrder(kitchenId, { status: "active", customer: "Meera Test" });
  await page.goto("/kitchen/orders");
  await expect(page.getByText("Found by Tiffin Picks · 15% commission")).toBeVisible();
  await page.getByRole("button", { name: `I already knew this customer (${order.code})` }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "We've asked the customer to confirm" }),
  ).toBeVisible();
  await expect(page.getByText(/waiting for the customer to confirm/)).toBeVisible();
  await expect(page.getByRole("button", { name: /I already knew this customer/ })).toHaveCount(0);
  await expectAccessible(page);

  const [{ email }] = await sql(
    "select u.email from auth.users u join public.orders o on o.customer_id = u.id where o.id = $1",
    [order.id],
  );
  const customer = await browser.newContext();
  const customerPage = await customer.newPage();
  // The order's customer already has an account: sign in with a link for it.
  const { data: link, error } = await service().auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  await customerPage.goto(
    `/auth/confirm?token_hash=${link.properties.hashed_token}&type=magiclink&next=/account`,
  );
  const question = customerPage.getByRole("region", { name: `Question from ${name}` });
  await expect(question).toContainText("says you were already their customer");
  await expectAccessible(customerPage);
  await question.getByRole("button", { name: "Yes, I was their customer" }).click();
  await expect(customerPage.getByRole("status").filter({ hasText: "Thanks for answering." })).toBeVisible();
  await expect(customerPage.getByRole("region", { name: `Question from ${name}` })).toHaveCount(0);
  await customer.close();

  await page.reload();
  await expect(page.getByText(/confirmed yours for later orders/)).toBeVisible();
});

test("a kitchen picks how long a cancelled plan's meals still go out", async ({ page }) => {
  const { kitchenId } = await signInWithKitchen(page);
  await page.goto("/kitchen/delivery");
  const notice = page.getByRole("region", { name: "When a customer cancels" });
  await expect(notice.getByLabel("The rest of that week", { exact: true })).toBeChecked();
  await notice.getByLabel("The rest of that week and the next week").check();
  await notice.getByRole("button", { name: "Save" }).click();
  await expect(notice.getByRole("status")).toContainText("Saved.");
  await expect(notice.getByLabel("The rest of that week and the next week")).toBeChecked();
  const [{ cancel_notice_weeks }] = await sql(
    "select cancel_notice_weeks from public.vendors where id = $1",
    [kitchenId],
  );
  expect(cancel_notice_weeks).toBe(2);
  await expectAccessible(page);

  await page.goto("/kitchen/earnings");
  await expect(page.getByText(/paid in advance for each week's meals/)).toBeVisible();
});
