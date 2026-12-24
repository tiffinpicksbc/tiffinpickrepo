import { expect, test } from "@playwright/test";
import { expectAccessible, formAlert, resetRateLimits, signInWithLink, sql } from "./support";

// Checkout up to the payment page. The local Worker has no Stripe keys, so placing the order stops with a clear
// message and nothing is held; the Stripe side is covered by unit tests and the database functions by RLS tests.

test.beforeEach(resetRateLimits);

const KITCHEN = "/kitchens/sample-surrey-home-kitchen";

async function weeklyPlanId() {
  const [{ id }] = await sql(
    `select p.id from public.plans p join public.vendors v on v.id = p.vendor_id
     where v.slug = 'sample-surrey-home-kitchen' and p.name = 'SAMPLE Weekday lunch'`,
  );
  return id as string;
}

test("ordering a plan asks the customer to sign in, then shows the price and delivery form", async ({
  page,
}) => {
  const plan = await weeklyPlanId();
  await page.goto(`${KITCHEN}/order?plan=${plan}`);
  await expect(page).toHaveURL(/\/account\/login\?next=/);

  await signInWithLink(page, { next: `${KITCHEN}/order?plan=${plan}` });
  await expect(page.getByRole("heading", { name: "Your order" })).toBeVisible();
  const summary = page.getByRole("complementary");
  await expect(summary).toContainText("SAMPLE Weekday lunch");
  await expect(summary).toContainText("Total");
  await expect(summary).toContainText("Earliest meals:");
  await expect(page.getByLabel("Start on or after")).not.toHaveValue("");
  await expectAccessible(page);

  // Required details are checked on the server.
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByText("Please enter a 10-digit phone number.")).toBeVisible();
  await expect(page.getByText("Please enter the full delivery address.")).toBeVisible();

  await page.getByLabel("Name for the delivery").fill("Asha Test");
  await page.getByLabel("Phone").fill("604 555 0177");
  await page.getByLabel("City").selectOption({ index: 1 });
  await page.getByLabel("Delivery address").fill("12 Test Ave, Unit 3");
  // A gift needs to say who it is from.
  await page.getByLabel(/This is a gift/).check();
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByText("Please say who the gift is from.")).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("Ravi");
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(formAlert(page)).toContainText("Online payment isn't switched on yet");
  // Nothing was placed or held.
  const [{ n }] = await sql(
    "select count(*)::int as n from public.orders where delivery_address = '12 Test Ave, Unit 3'",
  );
  expect(n).toBe(0);
});

test("unknown plans and kitchens are not found", async ({ page, request }) => {
  expect((await request.get(`${KITCHEN}/order?plan=00000000-0000-4000-8000-000000000000`)).status()).toBe(
    404,
  );
  expect((await request.get(`/kitchens/no-such-kitchen/order?plan=${await weeklyPlanId()}`)).status()).toBe(
    404,
  );
  await page.goto(KITCHEN);
  // Without Stripe on this deployment, the kitchen page offers sign-up instead.
  await expect(page.getByRole("heading", { name: "Online ordering opens soon" })).toBeVisible();
});

test("a credit the plan can't use is explained on the order summary", async ({ page }) => {
  const plan = await weeklyPlanId();
  const { id } = await signInWithLink(page, { next: "/kitchens" });
  // A welcome credit that needs a bigger plan than this one.
  await sql(
    `insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
     values ($1, 'launch', 1000, 0, now() + interval '30 days') on conflict do nothing`,
    [id],
  );
  await sql("update public.customer_credits set min_order_cents = 50000 where customer_id = $1", [id]);
  await page.goto(`${KITCHEN}/order?plan=${plan}`);
  const summary = page.getByRole("complementary");
  await expect(summary).not.toContainText("Tiffin Picks credit");
  await expect(summary).toContainText(
    "Your $10 welcome credit works on plans of $500 or more, so it isn't used on this one.",
  );
});
