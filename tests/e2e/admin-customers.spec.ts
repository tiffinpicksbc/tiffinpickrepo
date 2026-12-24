import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql, uniqueEmail } from "./support";

// Founder, 2026-12-23: "why can't I see customers?" Admins see everyone on the waitlist.

test("an admin sees waitlist customers and filters them by city", async ({ page }) => {
  const email = uniqueEmail("listed");
  await sql(
    `insert into public.waitlist_students (email, city, campus, diets, consent_email, consent_text, consent_version, consent_at)
     values ($1, 'hope', 'ufv_chilliwack', '{veg}', true, 'SAMPLE consent', 'test', now())`,
    [email],
  );
  await signInWithLink(page, { admin: true, next: "/admin" });
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Customers" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Customers" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toContainText("UFV Chilliwack");
  await expect(row).toContainText("Vegetarian");
  await expect(row).toContainText("Yes");
  await expectAccessible(page);

  await page.getByLabel("City").selectOption("surrey");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/city=surrey/);
  await expect(page.getByRole("row").filter({ hasText: email })).toHaveCount(0);
  await sql("delete from public.waitlist_students where email = $1", [email]);
});
