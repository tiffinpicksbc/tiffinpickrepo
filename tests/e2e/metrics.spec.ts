import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink } from "./support";

test.beforeEach(resetRateLimits);

test("admins see metrics, kitchen health and city coverage, and can change the range", async ({ page }) => {
  await signInWithLink(page, { admin: true, next: "/admin/metrics" });
  await page.goto("/admin/metrics");
  await expect(page.getByRole("heading", { level: 1, name: "Metrics" })).toBeVisible();
  await expect(page.getByText("Last 30 days")).toBeVisible();
  await expect(page.getByText("Meals delivered")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /SAMPLE Surrey Home Kitchen/ })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Surrey", exact: true })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page.getByText("Last 7 days")).toBeVisible();
  await expect(page.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
});

test("non-admins can't see metrics", async ({ page }) => {
  await signInWithLink(page, { next: "/account" });
  await page.goto("/admin/metrics");
  await expect(page).toHaveURL(/\/admin\/login/);
});
