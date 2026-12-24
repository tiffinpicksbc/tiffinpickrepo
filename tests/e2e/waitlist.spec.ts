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

test.describe("customer waitlist", () => {
  test("shows accessible errors when required fields are missing", async ({ page }) => {
    await page.goto("/#join");
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(formAlert(page)).toContainText("Please fix the 2 fields");
    const email = page.getByLabel("Email", { exact: true });
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#c-email-error")).toHaveText("Please enter a valid email address.");
    await expect(page.locator("#c-city-error")).toHaveText("Please choose your city.");
    await expectAccessible(page);
  });

  test("keeps what was typed after a validation error", async ({ page }) => {
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill("not-an-email");
    await page.getByLabel("City").selectOption("delta");
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(formAlert(page)).toBeVisible();
    await expect(page.getByLabel("City")).toHaveValue("delta");
  });

  test("saves a sign-up with consent proof", async ({ page }) => {
    const email = uniqueEmail("customer");
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("City").selectOption({ label: "Surrey (incl. Cloverdale, Newton, Fleetwood)" });
    await page.getByLabel(/Student\? Pick your campus/).selectOption({ label: "KPU Surrey" });
    // A household can tick more than one diet.
    await page.getByRole("checkbox", { name: "Vegetarian", exact: true }).check();
    await page.getByRole("checkbox", { name: "Non-vegetarian", exact: true }).check();
    await page.getByRole("checkbox", { name: /Tiffin Picks may email me/ }).check();
    await page.getByRole("button", { name: "Join the waitlist" }).click();

    await expect(page.getByRole("status")).toContainText("You're on the list!");

    const { data } = await service().from("waitlist_students").select("*").eq("email", email).single();
    expect(data).toMatchObject({
      city: "surrey",
      campus: "kpu_surrey",
      diets: ["veg", "non_veg"],
      postal_prefix: null,
      consent_email: true,
      consent_version: "2026-12-v2",
    });
    expect(data?.consent_text).toMatch(/may email me/);
    expect(data?.consent_at).toBeTruthy();
  });

  test("on a city page, an email is all it takes", async ({ page }) => {
    const email = uniqueEmail("citypage");
    await page.goto("/tiffin/chilliwack");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByRole("status")).toContainText("You're on the list!");
    const { data } = await service().from("waitlist_students").select("city").eq("email", email).single();
    expect(data).toEqual({ city: "chilliwack" });
  });

  test("email and city are enough, and no consent is stored without the box", async ({ page }) => {
    const email = uniqueEmail("minimal");
    await page.goto("/#join");
    await expect(page.getByRole("checkbox", { name: /Tiffin Picks may email me/ })).not.toBeChecked();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("City").selectOption("abbotsford");
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const { data } = await service().from("waitlist_students").select("*").eq("email", email).single();
    expect(data).toMatchObject({
      city: "abbotsford",
      campus: null,
      diets: [],
      consent_email: false,
      consent_text: null,
      consent_at: null,
    });
  });

  test("a repeat sign-up looks the same as a new one", async ({ page }) => {
    for (let i = 0; i < 2; i++) {
      await page.goto(`/?attempt=${i}#join`);
      await page.getByLabel("Email", { exact: true }).fill("sample-student-1@example.invalid");
      await page.getByLabel("City").selectOption("surrey");
      await page.getByRole("button", { name: "Join the waitlist" }).click();
      await expect(page.getByRole("status")).toContainText("You're on the list!");
    }
  });

  test("a bot filling the honeypot sees success but nothing is stored", async ({ page }) => {
    const email = uniqueEmail("bot");
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("City").selectOption("surrey");
    await page.locator('input[name="website"]').first().fill("http://spam.example", { force: true });
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const { count } = await service()
      .from("waitlist_students")
      .select("*", { count: "exact", head: true })
      .eq("email", email);
    expect(count).toBe(0);
  });

  test("rate-limits repeated submissions", async ({ page }) => {
    for (let i = 0; i < 6; i++) {
      await page.goto(`/?attempt=${i}#join`);
      await page.getByLabel("Email", { exact: true }).fill(uniqueEmail(`rl${i}`));
      await page.getByLabel("City").selectOption("surrey");
      await page.getByRole("button", { name: "Join the waitlist" }).click();
      if (i < 5) await expect(page.getByRole("status")).toBeVisible();
    }
    await expect(formAlert(page)).toContainText("Too many attempts");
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

test("a signed-in customer joins without typing their email, then sees and changes their place", async ({
  page,
}) => {
  const { email } = await signInWithLink(page, { next: "/tiffin/surrey" });
  const form = page.locator("#join");
  await expect(form.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(form.getByLabel("Email", { exact: true })).toHaveCount(0);
  await expectAccessible(page);
  await form.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(form.getByText("You're on the list!")).toBeVisible();
  await page.reload();
  // On the list: the header no longer asks them to join.
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Kitchens", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Join/ }),
  ).toHaveCount(0);
  expect(
    await sql("select city, consent_email from public.waitlist_students where email = $1", [email]),
  ).toEqual([{ city: "surrey", consent_email: false }]);

  await page.goto("/tiffin/delta");
  await expect(form.getByText("You're on the waitlist for")).toContainText("Surrey");
  await form.getByLabel("City").selectOption("delta");
  await form.getByText(/Yes, Tiffin Picks may email me/).click();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText("Saved.")).toBeVisible();
  expect(
    await sql("select city, consent_email from public.waitlist_students where email = $1", [email]),
  ).toEqual([{ city: "delta", consent_email: true }]);
});
