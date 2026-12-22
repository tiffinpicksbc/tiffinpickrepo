import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DayPicker } from "@/components/kitchen/day-picker";
import { PrintButton } from "@/components/kitchen/print-button";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { ALLERGENS } from "@/lib/constants/allergens";
import { addDays, pickDate, shortDate } from "@/lib/marketplace/kitchen-orders";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Prep sheet" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function PrepPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Prep searchParams={searchParams} />
    </Suspense>
  );
}

const allergenLabel = (value: string) =>
  ALLERGENS.find((a) => a.value === value)?.label.toLowerCase() ?? value;

async function Prep({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, kitchen } = await requireMyKitchen();
  const date = pickDate((await searchParams).date, addDays(todayInVancouver(), 1));

  const [{ data: mealRows }, { data: menuRows }] = await Promise.all([
    supabase
      .from("deliveries")
      .select("id, status, orders!inner(status, plan_name, what_is_in_a_meal)")
      .eq("vendor_id", kitchen.id)
      .eq("deliver_on", date)
      .in("status", ["scheduled", "out_for_delivery", "delivered"])
      .in("orders.status", ["awaiting_kitchen", "active", "completed"]),
    supabase
      .from("vendor_menu_days")
      .select("menu_items(name, allergens_contains)")
      .eq("vendor_id", kitchen.id)
      .eq("served_on", date),
  ]);
  const meals = mealRows ?? [];
  const dishes = (menuRows ?? []).flatMap((r) => (r.menu_items ? [r.menu_items] : []));

  // Meals per plan, accepted orders first; orders still waiting for you are counted apart.
  const byPlan = new Map<
    string,
    { name: string; inside: string | null; accepted: number; waiting: number }
  >();
  for (const m of meals) {
    const name = m.orders.plan_name ?? "Catering";
    const row = byPlan.get(name) ?? { name, inside: m.orders.what_is_in_a_meal, accepted: 0, waiting: 0 };
    if (m.orders.status === "awaiting_kitchen") row.waiting += 1;
    else row.accepted += 1;
    byPlan.set(name, row);
  }
  const plans = [...byPlan.values()].sort((a, b) => a.name.localeCompare(b.name));
  const accepted = plans.reduce((n, p) => n + p.accepted, 0);
  const waiting = plans.reduce((n, p) => n + p.waiting, 0);

  return (
    <KitchenSubpage
      title={`Prep sheet: ${shortDate(date)}`}
      intro="How many meals to cook, by plan, and your menu for the day."
    >
      <DayPicker path="/kitchen/prep" date={date} />
      <div className="print:hidden">
        <PrintButton label="Print the prep sheet" />
      </div>

      <Panel id="meals-heading" title={`Meals to cook: ${accepted}`}>
        {plans.length === 0 ? (
          <p className="text-muted">No meals on this day.</p>
        ) : (
          <table className="w-full text-left">
            <caption className="sr-only">Meals by plan on {shortDate(date)}</caption>
            <thead className="text-sm text-muted">
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Plan
                </th>
                <th scope="col" className="py-2 text-right font-semibold">
                  Meals
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {plans.map((p) => (
                <tr key={p.name}>
                  <th scope="row" className="py-3 pr-3 align-top font-normal">
                    <span className="font-semibold">{p.name}</span>
                    {p.inside && <span className="block text-sm text-muted">{p.inside}</span>}
                    {p.waiting > 0 && (
                      <span className="block text-sm">
                        +{p.waiting} more if you accept {p.waiting === 1 ? "the new order" : "the new orders"}
                      </span>
                    )}
                  </th>
                  <td className="py-3 text-right align-top text-2xl font-bold">{p.accepted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {waiting > 0 && (
          <p className="mt-3 text-sm text-muted">
            {waiting} {waiting === 1 ? "meal is" : "meals are"} from orders you have not accepted yet.
          </p>
        )}
      </Panel>

      <Panel id="menu-heading" title="Your menu for the day">
        {dishes.length === 0 ? (
          <p className="text-muted">
            You have not set dishes for this day. Customers see your menu on the{" "}
            <Link href="/kitchen/menu" className="font-semibold text-brand underline">
              menu page
            </Link>
            .
          </p>
        ) : (
          <ul className="list-disc space-y-1.5 pl-5">
            {dishes.map((d) => (
              <li key={d.name}>
                <span className="font-semibold">{d.name}</span>
                {d.allergens_contains.length > 0 && (
                  <span className="text-muted">
                    {" "}
                    · contains {d.allergens_contains.map(allergenLabel).join(", ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}
