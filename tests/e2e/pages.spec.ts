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
  "/demo/kitchens/newton-family-rasoi/order?plan=0",
  "/demo/kitchens/newton-family-rasoi/order?plan=0&step=paid",
  "/demo/kitchens/newton-family-rasoi/order?plan=0&step=accepted",
  "/demo/compare",
  "/tiffin",
  "/tiffin/surrey",
  "/demo/compare?k=newton-family-rasoi,fleetwood-veg-tiffin,willoughby-rasoi",
]) {
  test(`${path} renders and has no detectable accessibility violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1:visible")).toBeVisible();
    await expect(page.locator("h1:visible")).toHaveCount(1);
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
  await expect(page).toHaveTitle(/tiffin service and meal plans in Vancouver, Surrey/i);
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

test("every service city has a page with its city already chosen, listed in the sitemap", async ({
  page,
  request,
}) => {
  await page.goto("/tiffin/north-vancouver-district");
  await expect(
    page.getByRole("heading", { level: 1, name: "Indian tiffin in North Vancouver (District)" }),
  ).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Capilano University" })).toBeVisible();
  // The sign-up box has the city already picked.
  await expect(page.locator("#join").getByLabel("City")).toHaveValue("north_vancouver_district");
  await expect(page).toHaveTitle(/Tiffin service and meal plans in North Vancouver \(District\)/);
  expect((await request.get("/tiffin/seattle")).status()).toBe(404);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/tiffin/surrey");
  expect(sitemap).toContain("/tiffin/harrison-hot-springs");
});

test("search engines get the title, description and canonical link in the head", async ({ request }) => {
  const googlebot = {
    "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  };
  for (const path of ["/", "/kitchens", "/tiffin/surrey"]) {
    const html = await (await request.get(path, { headers: googlebot })).text();
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head, path).toMatch(/<title>[^<]+<\/title>/);
    expect(head, path).toContain('name="description"');
    expect(head, path).toContain('rel="canonical"');
  }
  expect((await request.get("/favicon.ico")).status()).toBe(200);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /kitchen/");
  expect(robots).not.toMatch(/Disallow: \/kitchens/);
});

test("unknown pages get a helpful 404", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "We couldn't find that page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find your city" })).toHaveAttribute("href", "/tiffin");
  await expectAccessible(page);
});

test("kitchens see which health authority covers their city and what a permit needs", async ({ page }) => {
  await page.goto("/vendors");
  const hint = page.locator("#k-city-authority");
  await page.getByLabel("Where is your kitchen?").selectOption("richmond");
  await expect(hint).toContainText("Food permits for Richmond come from Vancouver Coastal Health.");
  await page.getByLabel("Where is your kitchen?").selectOption("surrey");
  await expect(hint).toContainText("come from Fraser Health");
  await expect(hint.getByRole("link", { name: "How to get one" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.fraserhealth\.ca\//,
  );

  await page.getByRole("link", { name: "What you need for a permit" }).click();
  await expect(
    page.getByRole("heading", { name: "Food permits: what you need before you go live" }),
  ).toBeInViewport();
  await expect(page.getByText("FOODSAFE Level 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we check before you go live" })).toBeVisible();
});
