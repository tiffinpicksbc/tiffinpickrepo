import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink, sql } from "./support";

// The home page's two desktop designs (founder, 2026-12-24), switched by admins at /admin/site. Phones look the same
// with either. The database starts on the new design.

const setDesign = (design: "original" | "editorial") =>
  sql("update public.platform_settings set home_design = $1 where id", [design]);

test("the new design on a computer: photo hero, kitchen carousel, every link works", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The new design is for computers");
  await page.goto("/");
  const hero = page.locator(".ed-hero");
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText(
    /Tiffin and meal plans from local kitchens/,
  );
  // The old hero is hidden on computers, so there is only one h1 to read.
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  // The big photo loads on computers.
  await expect
    .poll(() => hero.locator("img.ed-photo").evaluate((img: HTMLImageElement) => img.currentSrc))
    .toContain("/images/hero-desktop-");

  // City search goes to the kitchens of that city.
  await hero.getByLabel("Where should it come?").selectOption("surrey");
  await hero.getByRole("button", { name: "Find kitchens" }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=surrey/);
  await page.goBack();

  // Meal style shortcuts.
  await expect(page.getByRole("navigation", { name: "Meal styles" }).getByRole("link")).toHaveCount(4);

  // The kitchen carousel: sample kitchens, marked as samples, with real links.
  // It loads once the page is scrolled near it.
  await page.locator("#orbit-heading").scrollIntoViewIfNeeded();
  const carousel = page.getByRole("region", { name: "Kitchens", exact: true });
  await expect(carousel).toBeVisible();
  await expect(carousel.getByText("Sample", { exact: true }).first()).toBeVisible();
  await carousel.getByRole("button", { name: "Next kitchen" }).click();
  await expect(carousel.locator(".dsh-sr")).toContainText("Kitchen 2 of");
  const see = carousel.getByRole("link", { name: "See kitchen" });
  const href = await see.getAttribute("href");
  expect(href).toMatch(/^\/demo\/kitchens\//);
  await see.click();
  await expect(page).toHaveURL(new RegExp(href!));
  await page.goto("/");
  await expectAccessible(page);
});

test("scrolling goes past the kitchen carousel both ways", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "The carousel is for computers");
  test.slow();
  // 2026-12-24: the carousel looped the scroll, so the wheel could never reach the sign-up box or the top again.
  await page.goto("/");
  await expect(page.locator("#orbit-heading")).toBeVisible();
  await page.mouse.move(700, 450);
  const joinTop = () => page.evaluate(() => document.getElementById("join")!.getBoundingClientRect().top);
  for (let i = 0; i < 200 && (await joinTop()) > 400; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(40);
  }
  await expect.poll(joinTop).toBeLessThan(900);
  for (let i = 0; i < 200 && (await page.evaluate(() => scrollY)) > 0; i++) {
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(40);
  }
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(50);
});

test("phones keep their own hero, and get the kitchen carousel once they scroll to it", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Phone check");
  test.slow();
  // Phones never download the large hero photo, nor the carousel's code before they scroll near it.
  const big: string[] = [];
  page.on("request", (r) => {
    if (/hero-desktop|kitchen-orbit|gsap/.test(r.url())) big.push(r.url());
  });
  await page.goto("/");
  await expect(page.locator(".ed-hero")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(big).toEqual([]);

  // founder, 2026-12-31: the dish carousel on phones too
  await page.locator("#orbit-heading").scrollIntoViewIfNeeded();
  const carousel = page.getByRole("region", { name: "Kitchens", exact: true });
  await expect(carousel).toBeVisible();
  await expect(carousel.getByText("Sample", { exact: true }).first()).toBeVisible();
  expect(big.some((u) => /hero-desktop/.test(u))).toBe(false);
  await expectAccessible(page);

  // Scrolling passes it both ways, never trapped.
  const joinTop = () => page.evaluate(() => document.getElementById("join")!.getBoundingClientRect().top);
  for (let i = 0; i < 200 && (await joinTop()) > 300; i++) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(40);
  }
  await expect.poll(joinTop).toBeLessThan(700);
  for (let i = 0; i < 300 && (await page.evaluate(() => scrollY)) > 0; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(40);
  }
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(50);
});

test("an admin switches the home page back to the original, and it is logged", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Runs once; the switch is shared by every test");
  const { id } = await signInWithLink(page, { admin: true, next: "/admin/site" });
  try {
    await expect(page.getByRole("heading", { level: 1, name: "Home page" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Show original" }).click();
    await expect(page.getByRole("button", { name: "Show new desktop design" })).toBeVisible();

    await page.goto("/");
    await expect(page.locator(".ed-hero")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/admin/site");
    await page.getByRole("button", { name: "Show new desktop design" }).click();
    await expect(page.getByRole("button", { name: "Show original" })).toBeVisible();
    const log = await sql(
      "select metadata->>'to' as design from public.audit_log where actor_id = $1 and action = 'set_home_design' order by id",
      [id],
    );
    expect(log.map((r) => r.design)).toEqual(["original", "editorial"]);
  } finally {
    await setDesign("editorial");
  }
});

test("customers can't open the home page switch", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Runs once");
  await signInWithLink(page, { next: "/admin/site" });
  await expect(page.getByRole("button", { name: /^Show / })).toHaveCount(0);
});
