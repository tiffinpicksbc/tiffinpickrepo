import { expect, test } from "@playwright/test";
import { expectAccessible } from "./support";

for (const path of [
  "/",
  "/vendors",
  "/privacy",
  "/terms",
  "/admin/login",
  "/demo",
  "/demo/kitchen-dashboard",
  "/demo/kitchens/newton-family-rasoi",
  "/demo/compare",
  "/demo/compare?k=newton-family-rasoi,fleetwood-veg-tiffin,willoughby-rasoi",
]) {
  test(`${path} renders and has no detectable accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expectAccessible(page);
    // Nothing may push the page wider than the screen (phones would zoom out).
    const [scrollWidth, clientWidth] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
}

test("landing page has SEO metadata and structured data", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/tiffin service in Vancouver, Surrey/i);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /tiffin/i);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
  const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(jsonLd.map((j) => JSON.parse(j)["@type"])).toEqual(["Organization", "WebSite", "FAQPage"]);
});

test("legal pages are clearly marked as drafts", async ({ page }) => {
  for (const path of ["/privacy", "/terms"]) {
    await page.goto(path);
    await expect(page.getByText("DRAFT: not final legal text")).toBeVisible();
  }
});

test("sitemap and robots are served, and admin is excluded", async ({ request }) => {
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/vendors");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /admin");
});

test("pages do not set any cookies for visitors", async ({ page, context }) => {
  await page.goto("/");
  await page.goto("/vendors");
  expect(await context.cookies()).toEqual([]);
});
