import { expect, test } from "@playwright/test";
import {
  expectAccessible,
  formAlert,
  resetRateLimits,
  service,
  signInWithLink,
  sql,
  uniqueEmail,
} from "./support";

test.beforeEach(resetRateLimits);

/**
 * A customer who signed up earlier: an account and its details, made directly so no email has gone to it (signing
 * in through a link first made CI's Supabase refuse the site's own email as too soon).
 */
async function registeredCustomer(city: string) {
  const email = uniqueEmail("registered");
  const { error } = await service().auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  const { error: rowError } = await service().from("waitlist_students").insert({ email, city });
  if (rowError) throw rowError;
  return email;
}

// Founder, 2026-12-24: no waitlist, "just sign up". An email and a code, then the city, then that city's kitchens.
test.describe("customer sign-up", () => {
  test("signs up from the home page in one go: email and details, then the code, then its kitchens", async ({
    page,
  }) => {
    const email = uniqueEmail("signup");
    await page.goto("/#join");
    const join = page.locator("#join");
    // Two choices (founder, 2026-12-24); "New here? Sign up" is open first.
    await expect(join.getByRole("button", { name: "New here? Sign up" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await join.getByLabel("Email", { exact: true }).fill(email);
    await join.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(join.locator("#c-city-error")).toHaveText("Please choose your city.");
    await expect(join.getByLabel("Email", { exact: true })).toHaveValue(email);
    await join.getByLabel("City").selectOption({ label: "Surrey (incl. Cloverdale, Newton, Fleetwood)" });
    await join.getByLabel(/Student\? Pick your campus/).selectOption({ label: "KPU Surrey" });
    await join.getByRole("checkbox", { name: "Vegetarian", exact: true }).check();
    await join.getByRole("checkbox", { name: "Non-vegetarian", exact: true }).check();
    await join.getByRole("checkbox", { name: /Tiffin Picks may email me/ }).check();
    await expectAccessible(page);
    await join.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(join.getByText(/We've emailed .* a code/)).toBeVisible();

    await join.getByLabel("Code from the email").fill("000000");
    await join.getByRole("button", { name: "Finish signing up" }).click();
    await expect(join.getByText(/That code didn't work/)).toBeVisible();
    const { data, error } = await service().auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    await join.getByLabel("Code from the email").fill(data.properties.email_otp);
    await join.getByRole("button", { name: "Finish signing up" }).click();
    // checks the code, saves the details and opens the kitchens: slower than one page load on CI
    await expect(page).toHaveURL(/\/kitchens\?city=surrey$/, { timeout: 15_000 });

    const { data: row } = await service().from("waitlist_students").select("*").eq("email", email).single();
    expect(row).toMatchObject({
      city: "surrey",
      campus: "kpu_surrey",
      diets: ["veg", "non_veg"],
      consent_email: true,
      consent_version: "2026-12-v2",
    });
    expect(row?.consent_at).toBeTruthy();
    // Signed up: the header offers the account, not sign-up.
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "My account" })).toHaveAttribute("href", "/account");
    await expect(nav.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  });

  test("signing up again with a registered email says so and keeps the details", async ({ page }) => {
    const email = await registeredCustomer("surrey");

    await page.goto("/signup");
    const box = page.getByRole("main");
    await box.getByLabel("Email", { exact: true }).fill(email);
    await box.getByLabel("City").selectOption("delta");
    await box.getByRole("button", { name: "Sign up", exact: true }).click();
    // Only once the site has sent its email: a code made before it would make Supabase refuse the site's email.
    await expect(box.getByText(/We've emailed .* a code/)).toBeVisible();
    const { data, error } = await service().auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    await box.getByLabel("Code from the email").fill(data.properties.email_otp);
    await box.getByRole("button", { name: "Finish signing up" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=surrey&registered=1$/, { timeout: 15_000 });
    await expect(page.getByRole("status").filter({ hasText: "You were already registered" })).toContainText(
      "Surrey",
    );
    expect(await sql("select city from public.waitlist_students where email = $1", [email])).toEqual([
      { city: "surrey" },
    ]);
  });

  test("log in asks only the email and the code, and never makes a new account", async ({ page }) => {
    const email = await registeredCustomer("surrey");

    await page.goto("/signup");
    const box = page.getByRole("main");
    await box.getByRole("button", { name: "Already signed up? Log in" }).click();
    await expect(box.getByLabel("City")).toHaveCount(0);
    // An email we don't know: told to sign up instead, and no account is made.
    const stranger = uniqueEmail("nobody");
    await box.getByLabel("Email", { exact: true }).fill(stranger);
    await box.getByRole("button", { name: "Email me a code" }).click();
    await expect(box.getByText(/don't have an account for this email yet/)).toBeVisible();
    expect(await sql("select count(*)::int as n from auth.users where email = $1", [stranger])).toEqual([
      { n: 0 },
    ]);

    await box.getByLabel("Email", { exact: true }).fill(email);
    await box.getByRole("button", { name: "Email me a code" }).click();
    // Only once the site has sent its email (see above).
    await expect(box.getByText(/We've emailed .* a sign-in link and a code/)).toBeVisible();
    const { data, error } = await service().auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    await box.getByLabel("Code from the email").fill(data.properties.email_otp);
    await box.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=surrey&back=1$/, { timeout: 15_000 });
    await expect(page.getByRole("status").filter({ hasText: "Welcome back" })).toContainText("Surrey");
  });

  test("logging in with an account that never picked a city says why it asks, once", async ({ page }) => {
    await signInWithLink(page, { next: "/account/welcome?login=1" });
    await expect(page.getByRole("status").filter({ hasText: "hasn't picked a city yet" })).toBeVisible();
    await page.getByLabel("City").selectOption("surrey");
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=surrey$/);
    await page.goto("/account/welcome?login=1");
    await expect(page).toHaveURL(/\/kitchens\?city=surrey&back=1$/);
  });

  test("a city page picks its city, and no consent is stored without the box", async ({ page }) => {
    await page.goto("/tiffin/chilliwack");
    await expect(page.locator("#join").getByRole("button", { name: "Sign up", exact: true })).toBeVisible();
    const { email } = await signInWithLink(page, { next: "/account/welcome?city=chilliwack" });
    await expect(page.getByLabel("City")).toHaveValue("chilliwack");
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=chilliwack$/);
    expect(
      await sql("select city, consent_email, consent_text from public.waitlist_students where email = $1", [
        email,
      ]),
    ).toEqual([{ city: "chilliwack", consent_email: false, consent_text: null }]);
  });

  // City search (founder, 2026-12-29): a town or neighbourhood picks its city; a town outside our cities still signs up.
  test("typing a neighbourhood picks its city, and the town is kept", async ({ page }) => {
    const { email } = await signInWithLink(page, { next: "/account/welcome" });
    await page.getByLabel("Town or neighbourhood").fill("Ladner");
    await expect(page.getByLabel("City")).toHaveValue("delta");
    await expect(page.getByText("Ladner is in Delta.")).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=delta&town=Ladner$/);
    expect(await sql("select city, town from public.waitlist_students where email = $1", [email])).toEqual([
      { city: "delta", town: "Ladner" },
    ]);
  });

  test("without JavaScript the server works the city out from the town", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const { email } = await signInWithLink(page, { next: "/account/welcome" });
    await page.getByLabel("Town or neighbourhood").fill("newton");
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page).toHaveURL(/\/kitchens\?city=surrey&town=Newton$/);
    expect(await sql("select city, town from public.waitlist_students where email = $1", [email])).toEqual([
      { city: "surrey", town: "Newton" },
    ]);
    await context.close();
  });

  test("a town outside our cities signs up, is told plainly, and shows on the demand page", async ({
    page,
    browser,
  }) => {
    const town = `Farville ${Date.now().toString(36)}`;
    await signInWithLink(page, { next: "/account/welcome" });
    await page.getByLabel("Town or neighbourhood").fill(town);
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page.locator("#c-city-error")).toContainText(`We don't know "${town}"`);
    await page.getByLabel("City").selectOption({ label: "Somewhere else (type your town)" });
    await page.getByRole("button", { name: "See kitchens" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/kitchens\\?town=${encodeURIComponent(town).replace("%20", "\\+")}$`),
    );
    await expect(page.getByRole("heading", { name: `No kitchen delivers to ${town} yet` })).toBeVisible();
    await expect(page.getByText(`You're signed up for ${town}`)).toBeVisible();
    await expect(page.locator("#results-heading")).toHaveCount(0);

    const admin = await browser.newPage();
    await signInWithLink(admin, { admin: true, next: "/admin" });
    const towns = admin
      .locator("section")
      .filter({ has: admin.getByRole("heading", { name: "Towns outside our cities" }) });
    await expect(towns.getByRole("row").filter({ hasText: town })).toContainText("1");
    await admin.close();
  });

  test("the city step needs a signed-in customer", async ({ page }) => {
    await page.goto("/account/welcome");
    await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Fwelcome$/);
  });
});

test.describe("kitchen interest", () => {
  test("validates and then saves a kitchen", async ({ page }) => {
    const email = uniqueEmail("kitchen");
    await page.goto("/vendors");
    await page.getByRole("button", { name: "Register my kitchen" }).click();
    await expect(formAlert(page)).toContainText("Please fix the 5 fields");
    await expect(page.locator("#permitStatus-error")).toHaveText("Please tell us about your food permit.");
    await expectAccessible(page);

    await page.getByLabel("Your name").fill("Asha");
    await page.getByLabel(/Kitchen name/).fill("E2E Test Kitchen");
    await page.getByLabel("Phone", { exact: true }).fill("604 555 0123");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Where is your kitchen?").selectOption("surrey");
    await page.getByText("Deliver to other cities too?").click();
    await page.getByRole("checkbox", { name: "Delta", exact: true }).check();
    await page.getByRole("checkbox", { name: "Surrey", exact: true }).check();
    await page.getByRole("radio", { name: "Application in progress" }).check();
    await page.getByRole("button", { name: "Register my kitchen" }).click();

    await expect(page.getByRole("status")).toContainText("we'll be in touch");
    const { data } = await service().from("waitlist_vendors").select("*").eq("email", email).single();
    expect(data).toMatchObject({
      contact_name: "Asha",
      business_name: "E2E Test Kitchen",
      phone: "+16045550123",
      city: "surrey",
      delivery_areas: ["surrey", "delta"],
      permit_status: "in_progress",
      already_delivers: null,
      consent_email: false,
    });
  });

  test("needs no kitchen name or extra cities", async ({ page }) => {
    const email = uniqueEmail("kitchen-min");
    await page.goto("/vendors");
    await page.getByLabel("Your name").fill("Ravi");
    await page.getByLabel("Phone", { exact: true }).fill("778-555-0100");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Where is your kitchen?").selectOption("chilliwack");
    await page.getByRole("radio", { name: "Not yet" }).check();
    await page.getByRole("button", { name: "Register my kitchen" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const { data } = await service().from("waitlist_vendors").select("*").eq("email", email).single();
    expect(data).toMatchObject({ business_name: null, delivery_areas: ["chilliwack"], permit_status: "no" });
  });
});

test("a signed-up customer goes straight to their kitchens, and can change their city", async ({ page }) => {
  const { email } = await signInWithLink(page, { next: "/account/welcome" });
  await page.getByLabel("City").selectOption("surrey");
  await page.getByRole("button", { name: "See kitchens" }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=surrey$/);

  await page.goto("/account/welcome");
  await expect(page).toHaveURL(/\/kitchens\?city=surrey&registered=1$/);
  await expect(page.getByRole("status").filter({ hasText: "You were already registered" })).toContainText(
    "Surrey",
  );
  await page.goto("/");
  await expect(page.locator("#join")).toContainText("You're signed up for");
  // Signed up: a way to change city, never a loop back to sign-up (founder, 2026-12-24).
  await expect(page.locator("#join").getByRole("link", { name: "Change city" })).toHaveAttribute(
    "href",
    "/account/welcome?city=surrey&edit=1",
  );

  await page.goto("/account/welcome?edit=1");
  await expect(page.getByText("You're signed up for")).toContainText("Surrey");
  await page.getByLabel("City").selectOption("delta");
  await page.getByText(/Yes, Tiffin Picks may email me/).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=delta$/);
  expect(
    await sql("select city, consent_email from public.waitlist_students where email = $1", [email]),
  ).toEqual([{ city: "delta", consent_email: true }]);
});
