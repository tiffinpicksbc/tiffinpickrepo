import { expect, test } from "@playwright/test";
import { expectAccessible, signInWithLink } from "./support";

test("customers can filter sample kitchens by city and diet", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("note")).toContainText("made up");
  await expect(page.getByRole("heading", { name: /16 sample kitchens across/ })).toBeVisible();

  await page.getByLabel("Your city").selectOption("surrey");
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page).toHaveURL(/city=surrey/);
  // Tapping a diet chip updates the list straight away.
  await page.getByRole("checkbox", { name: "Jain", exact: true }).check();
  await expect(page).toHaveURL(/city=surrey.*diet=jain/);
  await expect(
    page.getByRole("heading", { name: "1 sample kitchen with Jain meals delivers to Surrey" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "See menu and plans for Fleetwood Veg Tiffin" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fleetwood Veg Tiffin" })).toBeVisible();
  await expect(page.getByText("$11.99")).toBeVisible();
  await expect(page.getByRole("heading", { name: "This is a sample kitchen" })).toBeVisible();
});

test("customers can pick more than one diet", async ({ page }) => {
  await page.goto("/demo?city=surrey&diet=veg&diet=non_veg");
  await expect(page.getByRole("checkbox", { name: "Vegetarian", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Non-vegetarian", exact: true })).toBeChecked();
  await expect(
    page.getByRole("heading", { name: /sample kitchens? with Vegetarian and Non-vegetarian meals deliver/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Any diet" }).click();
  await expect(page.getByRole("checkbox", { name: "Vegetarian", exact: true })).not.toBeChecked();
});

test("customers can hide kitchens that use an allergen, and see allergens on each kitchen", async ({
  page,
}) => {
  await page.goto("/demo?city=surrey&diet=veg");
  await expect(page.getByRole("link", { name: "See menu and plans for Fleetwood Veg Tiffin" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Peanuts" }).check();
  await expect(page).toHaveURL(/avoid=peanuts/);
  await expect(page.getByRole("heading", { name: /without peanuts$/ })).toBeVisible();
  // Fleetwood's food contains peanuts.
  await expect(page.getByRole("link", { name: "See menu and plans for Fleetwood Veg Tiffin" })).toHaveCount(
    0,
  );
  await expect(page.getByText(/ask the kitchen before you order/)).toBeVisible();

  await page.getByRole("link", { name: "See menu and plans for Newton Family Rasoi" }).click();
  await expect(page.getByRole("heading", { name: "Allergens" })).toBeVisible();
  await expect(page.getByText("Milk, Wheat (gluten)")).toBeVisible();
  await expect(page.getByText("Tree nuts")).toBeVisible();
});

test("a city with no sample kitchens points people to the waitlist", async ({ page }) => {
  await page.goto("/demo?city=bowen_island");
  await expect(page.getByText("No sample kitchens here yet")).toBeVisible();
});

test("kitchen owners see the onboarding steps and a sample dashboard", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("link", { name: "I run a kitchen" }).click();
  await expect(page).toHaveURL(/\/demo\/kitchen-dashboard$/);
  await expect(page.getByRole("link", { name: "I run a kitchen" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "We check it, then you go live" })).toBeVisible();
  // The sample portal's tabs work (founder: "I can't click on any of the tabs").
  await expect(page.getByRole("heading", { name: "Tomorrow you cook 9 meals" })).toBeVisible();
  const surrey = page.getByRole("region", { name: "Deliveries in Surrey" });
  await surrey.getByRole("button", { name: "Delivered" }).first().click();
  await expect(surrey.getByText("Delivered ✓")).toBeVisible();
  await page.getByRole("tab", { name: /New orders/ }).click();
  await expect(page.getByRole("tab", { name: /New orders/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Accept" }).first().click();
  await expect(page.getByText("Accepted. It's on your list from Monday.")).toBeVisible();
  await page.getByRole("tab", { name: "Menu" }).press("ArrowRight");
  await page.getByRole("tab", { name: "Plans" }).click();
  await expect(page.getByRole("heading", { name: "Your plans and prices" })).toBeVisible();
  await page.getByRole("tab", { name: "Money" }).click();
  await expect(page.getByText(/Paid to your bank/).first()).toBeVisible();
  await expect(page.getByRole("tab", { name: "Customers" })).toHaveCount(0);
  await expectAccessible(page);
});

test("demo pages are kept out of search engines and never say permit checked", async ({ page }) => {
  for (const path of ["/demo", "/demo/kitchen-dashboard", "/demo/kitchens/ladner-lunchbox"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByText(/permit checked/i)).toHaveCount(0);
  }
});

test("unknown sample kitchens are a 404", async ({ request }) => {
  expect((await request.get("/demo/kitchens/not-a-kitchen")).status()).toBe(404);
});

test("customers can pick kitchens to compare from the cards", async ({ page }) => {
  // A diet filter shows one list, without the highlight rows.
  await page.goto("/demo?city=surrey&diet=veg");
  // In page order, as a person scrolling down would.
  await page.getByRole("button", { name: "Compare Fleetwood Veg Tiffin" }).click();
  await expect(page.getByRole("complementary", { name: "Kitchens to compare" })).toContainText(
    "Pick one more",
  );
  await page.getByRole("button", { name: "Compare Newton Family Rasoi" }).click();
  await expect(page.getByRole("button", { name: "Compare Newton Family Rasoi" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("link", { name: "Compare 2" }).click();

  await expect(page).toHaveURL(/\/demo\/compare\?k=fleetwood-veg-tiffin,newton-family-rasoi$/);
  await expect(page.getByRole("columnheader", { name: /Newton Family Rasoi/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Trial meal/ })).toContainText("$11.99Lowest");
  await page.getByRole("link", { name: "Remove Newton Family Rasoi from the comparison" }).click();
  await expect(
    page.getByText("Pick at least one more kitchen to compare with Fleetwood Veg Tiffin."),
  ).toBeVisible();
});

test("the compare page has its own picker", async ({ page }) => {
  await page.goto("/demo/compare");
  await page.getByRole("checkbox", { name: /Ladner Lunchbox/ }).check();
  await page.getByRole("checkbox", { name: /Point Grey Thali/ }).check();
  await page.getByRole("button", { name: "Compare selected" }).click();
  await expect(page.getByRole("region", { name: "Comparison" })).toContainText("Point Grey Thali");
  await expect(page.getByRole("region", { name: "Comparison" })).toContainText("Ladner Lunchbox");
  await expect(page.getByRole("rowheader", { name: "Allergens" })).toBeVisible();
});

test("use my location picks the nearest city", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 49.1328, longitude: -122.8456 }); // Newton, Surrey
  await page.goto("/demo", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/city=surrey/);
  await expect(page.getByRole("heading", { name: /deliver to Surrey/ })).toBeVisible();
});

// Founder, 2026-12-24: the plans didn't tap, and a logged-in customer was still asked to sign up.
// Founder, 2026-12-24: "select and then pay and then sample receipt ... this is how the receipt will be sent to you".
test("a sample kitchen's plan goes through a demo checkout, waits for the kitchen, then shows the receipt", async ({
  page,
}) => {
  await page.goto("/demo/kitchens/abbotsford-desi-kitchen");
  await page.getByRole("link", { name: /5 meals a week/ }).click();
  await expect(page).toHaveURL(/\/demo\/kitchens\/abbotsford-desi-kitchen\/order\?plan=0$/);
  await expect(page.getByRole("heading", { name: "Check out (demo)" })).toBeVisible();
  await expect(page.getByText("5 meals a week from Abbotsford Desi Kitchen, 5 meals.")).toBeVisible();
  // No card or address boxes: the demo never collects them.
  await expect(page.getByRole("textbox")).toHaveCount(0);
  const days = page.getByRole("radio");
  await expect(days).toHaveCount(3);
  await days.nth(1).check();
  const secondDay = await days.nth(1).evaluate((el) => (el.parentElement?.textContent ?? "").trim());
  // $54.99 for the food and $1.50 delivery for each of the 5 meals.
  await page.getByRole("button", { name: "Pay $62.49 (demo)" }).click();

  await expect(page).toHaveURL(/step=paid/);
  await expect(page.locator("h1")).toHaveText("Paid (demo). Waiting for the kitchen to accept the order.");
  // The founder's printer prints the receipt as soon as it is paid (founder, 2026-12-24: "this one").
  await page.getByRole("heading", { name: "Your receipt" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Tear off" })).toBeVisible();
  const printed = page.getByRole("group", { name: "Receipt from Abbotsford Desi Kitchen" });
  await expect(printed).toContainText("Order TP-DEMO");
  await expect(printed).toContainText("Total paid$62.49");
  await expect(printed).toContainText("Sample receipt: nothing was ordered or paid");
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  const paidEmail = page.getByRole("article", { name: "Sample payment email" });
  await expect(paidEmail).toContainText(
    "Order TP-DEMO: payment received, waiting for Abbotsford Desi Kitchen to accept",
  );
  await expect(paidEmail).toContainText("$62.49");
  await expectAccessible(page);

  await page.getByRole("link", { name: "See the kitchen accept it (demo)" }).click();
  await expect(page).toHaveURL(/step=accepted/);
  await expect(page.locator("h1")).toHaveText("Abbotsford Desi Kitchen accepted your sample order.");
  const email = page.getByRole("article", { name: "Sample order email" });
  await expect(email).toContainText("Order TP-DEMO confirmed: Abbotsford Desi Kitchen accepted your order");
  await expect(email).toContainText(`Your first meal is planned for ${secondDay}.`);
  await expect(email).toContainText("Receipt for order TP-DEMO");
  await expectAccessible(page);

  await page.getByRole("link", { name: "Try another plan" }).click();
  await expect(page).toHaveURL(/\/demo\/kitchens\/abbotsford-desi-kitchen#plans-heading$/);
});

test("a logged-in customer on a sample kitchen is sent to real kitchens, not asked to sign up", async ({
  page,
}) => {
  await page.goto("/demo/kitchens/abbotsford-desi-kitchen");
  const box = page.getByRole("complementary");
  await expect(box.getByRole("link", { name: "Sign up" })).toBeVisible();

  await signInWithLink(page, { next: "/account/welcome" });
  await page.getByLabel("City").selectOption("abbotsford");
  await page.getByRole("button", { name: "See kitchens" }).click();
  await expect(page).toHaveURL(/\/kitchens\?city=abbotsford$/);
  await page.goto("/demo/kitchens/abbotsford-desi-kitchen");
  await expect(box.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  await expect(box).toContainText("You're logged in as");
  await expect(box.getByRole("link", { name: "See real kitchens" })).toHaveAttribute(
    "href",
    "/kitchens?city=abbotsford",
  );
  await page.goto("/demo");
  await expect(page.getByRole("link", { name: "Invite a friend" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Sign up", exact: true })).toHaveCount(0);
});

// Founder, 2026-12-24: printing showed a blank page, and dropping the torn-off receipt on Print should print it.
test("the demo receipt prints on the first page, and dropping it on Print opens printing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1500 });
  await page.goto("/demo/kitchens/chilliwack-home-tiffin/order?plan=trial&step=paid");
  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => {
      (window as unknown as { printed: number }).printed++;
    };
  });
  await page.getByRole("heading", { name: "Your receipt" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Tear off" })).toBeVisible();

  const paper = page.getByRole("group", { name: "Receipt from Chilliwack Home Tiffin" });
  const button = page.getByRole("button", { name: "Print or save as PDF" });
  const from = (await paper.boundingBox())!;
  const to = (await button.boundingBox())!;
  const sx = from.x + from.width / 2;
  await page.mouse.move(sx, from.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(sx, from.y + 60 + i * 12); // pulled past the cutter: torn
  const tx = to.x + to.width / 2;
  const ty = to.y + to.height / 2;
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(sx + ((tx - sx) * i) / 12, from.y + 180 + ((ty - from.y - 180) * i) / 12);
  }
  await expect(button).toHaveAttribute("data-drop-hover", "");
  // It shrinks as it nears the button.
  expect((await paper.boundingBox())!.width).toBeLessThan(from.width * 0.7);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await expect(button).not.toHaveAttribute("data-drop-hover");

  // On paper only the real receipt is laid out, at the top of the first page.
  await page.emulateMedia({ media: "print" });
  const printed = page.locator("[data-print]");
  await expect(printed).toBeVisible();
  await expect(printed).toContainText("Total paid$12.99");
  expect((await printed.boundingBox())!.y).toBeLessThan(40);
  await expect(page.getByRole("heading", { name: "Your receipt" })).toBeHidden();
});

// Founder, 2026-12-25: "Where do I see the price range?" The sample page has it too, like /kitchens.
test("the price range narrows the sample kitchens", async ({ page }) => {
  await page.goto("/demo?sort=per_meal", { waitUntil: "networkidle" });
  const top = page.getByRole("slider", { name: "Highest price a meal" });
  const lowest = Number(await page.getByRole("slider", { name: "Lowest price a meal" }).getAttribute("min"));
  await top.focus();
  await page.keyboard.press("Home");
  await expect(page.getByText(`Up to $${lowest / 100}`)).toBeVisible();
  await page.getByRole("button", { name: "Show kitchens" }).click();
  await expect(page).toHaveURL(new RegExp(`max=${lowest}`));
  await expect(
    page.getByRole("heading", { name: new RegExp(`up to \\$${lowest / 100} a meal`) }),
  ).toBeVisible();
  await expectAccessible(page);
});
