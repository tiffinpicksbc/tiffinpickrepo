import { expect, test } from "@playwright/test";
import { expectAccessible, resetRateLimits, signInWithLink, sql, uniqueEmail } from "./support";

// Founder, 2026-12-24: invite links. The friend gets the waitlist welcome credit; the inviter gets $5 once the
// friend's first meal is delivered (that part is covered by supabase/tests/credits.test.ts).

test.beforeEach(resetRateLimits);

test("a customer shares their invite link and sees the friend who joined through it", async ({
  page,
  browser,
}) => {
  const inviter = await signInWithLink(page, { next: "/account" });
  const invite = page.getByRole("region", { name: "Invite a friend" });
  await expect(invite).toContainText(
    "You get $5 once their first meal from a plan of $100 or more is delivered, for up to 5 friends a month.",
  );
  const link = (await invite.getByText(/\/r\/[A-Z2-9]{8}$/).textContent())!.trim();
  const code = link.split("/r/")[1];
  await expectAccessible(page);

  const friendContext = await browser.newContext();
  const friend = await friendContext.newPage();
  const email = uniqueEmail("invited");
  try {
    await friend.goto(`/r/${code}`);
    await expect(friend).toHaveURL(/\/\?invited=1#join$/);
    await friend.getByLabel("Email", { exact: true }).fill(email);
    await friend.getByLabel("City").selectOption("surrey");
    await friend.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(
      friend
        .getByRole("status")
        .filter({ hasText: /on the list|waitlist/i })
        .first(),
    ).toBeVisible();
    await expect
      .poll(
        async () =>
          (await sql("select referrer_id from public.referrals where referred_email = $1", [email]))[0]
            ?.referrer_id,
      )
      .toBe(inviter.id);

    await page.reload();
    await expect(invite).toContainText("1 friend has joined through your link.");
  } finally {
    await friendContext.close();
    await sql("delete from public.referrals where referred_email = $1", [email]);
    await sql("delete from public.waitlist_students where email = $1", [email]);
  }
});

test("a friend can type the invite code instead of opening the link", async ({ page, browser }) => {
  const inviter = await signInWithLink(page, { next: "/account" });
  const code = (await page
    .getByText(/^[A-HJ-NP-Z2-9]{8}$/)
    .first()
    .textContent())!.trim();
  const friendContext = await browser.newContext();
  const friend = await friendContext.newPage();
  const email = uniqueEmail("typed");
  try {
    await friend.goto("/#join");
    await friend.getByLabel("Email", { exact: true }).fill(email);
    await friend.getByLabel("City").selectOption("surrey");
    await friend.getByText("Have an invite code from a friend?").click();
    await friend.getByLabel(/Invite code/).fill("WRONG000");
    await friend.getByRole("button", { name: "Join the waitlist" }).click();
    await expect(friend.getByText("Check the code: it has 8 letters and numbers.")).toBeVisible();
    await friend.getByLabel(/Invite code/).fill(code.toLowerCase());
    await friend.getByRole("button", { name: "Join the waitlist" }).click();
    await expect
      .poll(
        async () =>
          (await sql("select referrer_id from public.referrals where referred_email = $1", [email]))[0]
            ?.referrer_id,
      )
      .toBe(inviter.id);
  } finally {
    await friendContext.close();
    await sql("delete from public.referrals where referred_email = $1", [email]);
    await sql("delete from public.waitlist_students where email = $1", [email]);
  }
});

test("an unknown invite code still opens the waitlist", async ({ page }) => {
  await page.goto("/r/not-a-code");
  await expect(page).toHaveURL(/\/\?invited=1#join$/);
  await expect(page.getByRole("button", { name: "Join the waitlist" })).toBeVisible();
});
