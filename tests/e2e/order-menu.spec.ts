import { expect, test } from "@playwright/test";
import { paidOrder } from "./kitchen-orders-fixture";
import { expectAccessible, resetRateLimits, signInWithLink, sql } from "./support";

test.beforeEach(resetRateLimits);

test("a customer sees the kitchen's menu for each upcoming meal day, with its allergens", async ({
  page,
}) => {
  const [{ id: kitchenId }] = await sql(
    "select id from public.vendors where business_name = 'SAMPLE Surrey Home Kitchen'",
  );
  // The next weekday at least 2 days away (the sample kitchen delivers Monday to Friday).
  const [{ offset }] = await sql(
    `select d as offset from generate_series(2, 9) d
     where extract(isodow from public.vancouver_today() + d) between 1 and 5 order by d limit 1`,
  );
  await sql(
    `insert into public.vendor_menu_days (vendor_id, served_on, menu_item_id)
     select $1, public.vancouver_today() + $2::int, m.id from public.menu_items m
     where m.vendor_id = $1 and m.name in ('SAMPLE Dal makhani', 'SAMPLE Roti (4)')
     on conflict do nothing`,
    [kitchenId, offset],
  );
  const order = await paidOrder(kitchenId, { status: "active", customer: "Meera", days: [offset] });
  const me = await signInWithLink(page, { next: "/account" });
  await sql("update public.orders set customer_id = $1 where id = $2", [me.id, order.id]);

  await page.goto(`/account/orders/${order.id}`);
  const meal = page.getByRole("listitem").filter({ hasText: "On the menu:" });
  await expect(meal).toContainText("SAMPLE Dal makhani");
  await expect(meal).toContainText("SAMPLE Roti (4)");
  await expect(meal).toContainText(/Contains: .*Milk/);
  await expect(meal).toContainText("May contain: Mustard");
  await expect(page.getByText("traces are possible")).toBeVisible();
  await expect(meal.getByRole("button", { name: /Skip/ })).toBeVisible();
  await expectAccessible(page);
});
