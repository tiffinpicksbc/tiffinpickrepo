import { expect, test } from "@playwright/test";
import { expectAccessible, formAlert, resetRateLimits, service, uniqueEmail } from "./support";

test.beforeEach(resetRateLimits);

test.describe("student waitlist", () => {
  test("shows accessible errors when required fields are missing", async ({ page }) => {
    await page.goto("/#join");
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(formAlert(page)).toContainText("Please fix");
    const email = page.getByLabel("Email", { exact: true });
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#s-email-error")).toHaveText("Please enter a valid email address.");
    await expect(page.locator("#s-postal-error")).toContainText("postal code or choose");
    await expectAccessible(page);
  });

  test("keeps what was typed after a validation error", async ({ page }) => {
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill("not-an-email");
    await page.getByLabel("First name").fill("Priya");
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(formAlert(page)).toBeVisible();
    await expect(page.getByLabel("First name")).toHaveValue("Priya");
  });

  test("saves a sign-up with consent proof and only the postal prefix", async ({ page }) => {
    const email = uniqueEmail("student");
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("First name").fill("Priya");
    await page.getByLabel("Postal code").fill("v3w 1a1");
    await page.getByLabel("Nearest campus").selectOption({ label: "KPU Surrey" });
    await page.getByRole("radio", { name: "Vegetarian", exact: true }).check();
    await page.getByRole("checkbox", { name: "Punjabi" }).check();
    await page.getByRole("checkbox", { name: "Gujarati" }).check();
    await page.getByLabel("Monthly food budget").selectOption("200_300");
    await page.getByRole("checkbox", { name: /Tiffin Picks may email me/ }).check();
    await page.getByRole("button", { name: "Join the waitlist" }).click();

    await expect(page.getByRole("status")).toContainText("You're on the list!");

    const { data } = await service().from("waitlist_students").select("*").eq("email", email).single();
    expect(data).toMatchObject({
      first_name: "Priya",
      postal_prefix: "V3W",
      campus: "kpu_surrey",
      diet: "veg",
      cuisines: ["punjabi", "gujarati"],
      budget_range: "200_300",
      consent_email: true,
      consent_version: "2026-12-v1",
    });
    expect(data?.consent_text).toMatch(/may email me/);
    expect(data?.consent_at).toBeTruthy();
  });

  test("consent box is unchecked by default and no consent is stored without it", async ({ page }) => {
    const email = uniqueEmail("noconsent");
    await page.goto("/#join");
    await expect(page.getByRole("checkbox", { name: /Tiffin Picks may email me/ })).not.toBeChecked();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Nearest campus").selectOption({ label: "UBC Vancouver" });
    await page.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const { data } = await service().from("waitlist_students").select("*").eq("email", email).single();
    expect(data).toMatchObject({ consent_email: false, consent_text: null, consent_at: null });
  });

  test("a repeat sign-up looks the same as a new one", async ({ page }) => {
    for (let i = 0; i < 2; i++) {
      await page.goto(`/?attempt=${i}#join`);
      await page.getByLabel("Email", { exact: true }).fill("sample-student-1@example.invalid");
      await page.getByLabel("Postal code").fill("V3W");
      await page.getByRole("button", { name: "Join the waitlist" }).click();
      await expect(page.getByRole("status")).toContainText("You're on the list!");
    }
  });

  test("a bot filling the honeypot sees success but nothing is stored", async ({ page }) => {
    const email = uniqueEmail("bot");
    await page.goto("/#join");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Postal code").fill("V3W");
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
      await page.getByLabel("Postal code").fill("V3W");
      await page.getByRole("button", { name: "Join the waitlist" }).click();
      if (i < 5) await expect(page.getByRole("status")).toBeVisible();
    }
    await expect(formAlert(page)).toContainText("Too many attempts");
  });
});

test.describe("vendor interest", () => {
  test("validates and then saves a vendor", async ({ page }) => {
    const email = uniqueEmail("vendor");
    await page.goto("/vendors");
    await page.getByRole("button", { name: "Register interest" }).click();
    await expect(formAlert(page)).toBeVisible();
    await expect(page.locator("#cuisines-error")).toHaveText("Please choose at least one cuisine.");

    await page.getByLabel("Business name").fill("E2E Test Kitchen");
    await page.getByLabel("Contact name").fill("Asha");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Phone", { exact: true }).fill("604 555 0123");
    await page.getByRole("checkbox", { name: "South Indian" }).check();
    await page.getByLabel("Areas you deliver to").fill("Surrey, v3w, Delta");
    await page.getByRole("radio", { name: "Application in progress" }).check();
    await page.getByLabel("Which health authority?").selectOption("fraser_health");
    await page.getByRole("radio", { name: "Yes", exact: true }).check();
    await page.getByLabel(/how many meals/i).fill("50");
    await page.getByRole("button", { name: "Register interest" }).click();

    await expect(page.getByRole("status")).toContainText("we'll be in touch");
    const { data } = await service().from("waitlist_vendors").select("*").eq("email", email).single();
    expect(data).toMatchObject({
      business_name: "E2E Test Kitchen",
      phone: "+16045550123",
      cuisines: ["south_indian"],
      delivery_areas: ["Surrey", "V3W", "Delta"],
      permit_status: "in_progress",
      permit_authority: "fraser_health",
      already_delivers: true,
      daily_capacity: 50,
      consent_email: false,
    });
  });
});
