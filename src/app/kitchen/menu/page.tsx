import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DayMenuForm, DishForm } from "@/components/kitchen/menu-forms";
import { MenuPhotoReader } from "@/components/kitchen/menu-photo-reader";
import { TIFFY } from "@/lib/tiffy/answer";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { allergenLabel } from "@/lib/constants/allergens";
import { labelFor, PICKABLE_DIETS } from "@/lib/constants/options";
import { todayInVancouver } from "@/lib/validation/kitchen";
import { ISO_WEEKDAYS, isoWeekday, weekOf } from "@/lib/validation/menu";
import { removeDish } from "@/server/actions/kitchen-menu";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Menu" };

export default function MenuPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Menu searchParams={searchParams} />
    </Suspense>
  );
}

const dayLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

async function Menu({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { supabase, kitchen } = await requireMyKitchen();
  const today = todayInVancouver();
  const { week } = await searchParams;
  const start = week && /^\d{4}-\d{2}-\d{2}$/.test(week) && week >= today ? week : today;
  const days = weekOf(start);
  const shift = (n: number) => {
    const d = new Date(`${days[0]}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };

  const [{ data: dishRows }, { data: menuRows }, { data: dayRows }, { data: closedRows }] = await Promise.all(
    [
      supabase
        .from("menu_items")
        .select("id, name, description, diets, allergens_contains, allergens_may_contain")
        .eq("vendor_id", kitchen.id)
        .is("deleted_at", null)
        .order("sort_order")
        .order("created_at"),
      supabase
        .from("vendor_menu_days")
        .select("served_on, menu_item_id")
        .eq("vendor_id", kitchen.id)
        .gte("served_on", days[0])
        .lte("served_on", days[6]),
      supabase.from("vendor_delivery_days").select("weekday").eq("vendor_id", kitchen.id),
      supabase
        .from("vendor_closed_dates")
        .select("closed_on")
        .eq("vendor_id", kitchen.id)
        .gte("closed_on", days[0])
        .lte("closed_on", days[6]),
    ],
  );
  const dishes = dishRows ?? [];
  const deliveryDays = new Set((dayRows ?? []).map((d) => d.weekday));
  const closed = new Set((closedRows ?? []).map((d) => d.closed_on));
  const servingDays = days.filter((d) => d >= today && deliveryDays.has(isoWeekday(d)) && !closed.has(d));

  return (
    <KitchenSubpage
      title="Menu"
      intro="Add your dishes once, with what is in them. Then pick what you serve each delivery day."
    >
      <Panel id="tiffy-heading" title={`Add dishes from a photo with ${TIFFY}`}>
        <MenuPhotoReader />
      </Panel>
      <Panel id="dishes-heading" title={`Your dishes (${dishes.length})`}>
        <p className="text-sm text-muted">
          List every priority allergen in each dish under “Contains”, and under “May contain” any that could
          get in from your kitchen. Customers see both, and you are responsible for keeping them accurate.
        </p>
        {dishes.length === 0 ? (
          <p className="mt-4 text-muted">No dishes yet. Add your first one below.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {dishes.map((dish) => (
              <li key={dish.id} className="py-4">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{dish.name}</span>
                    <span className="text-sm text-muted">
                      {dish.diets.map((d) => labelFor(PICKABLE_DIETS, d)).join(", ")}
                      {dish.allergens_contains.length > 0 &&
                        ` · Contains ${dish.allergens_contains.map(allergenLabel).join(", ").toLowerCase()}`}
                      {dish.allergens_may_contain.length > 0 &&
                        ` · May contain ${dish.allergens_may_contain.map(allergenLabel).join(", ").toLowerCase()}`}
                    </span>
                  </summary>
                  <div className="mt-4 space-y-4">
                    <DishForm
                      current={{
                        id: dish.id,
                        name: dish.name,
                        description: dish.description ?? "",
                        diets: dish.diets,
                        contains: dish.allergens_contains,
                        mayContain: dish.allergens_may_contain,
                      }}
                    />
                    <form action={removeDish}>
                      <input type="hidden" name="id" value={dish.id} />
                      <Button type="submit" variant="secondary">
                        Remove {dish.name}
                      </Button>
                    </form>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="add-dish-heading" title="Add a dish">
        <DishForm />
      </Panel>

      <Panel id="week-heading" title="This week's menu">
        <nav aria-label="Weeks" className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm">
          {days[0] > today ? (
            <a
              className="font-semibold text-brand underline-offset-4 hover:underline"
              href={`?week=${shift(-7)}`}
            >
              ← Earlier week
            </a>
          ) : (
            <span />
          )}
          <span className="font-semibold">Week of {dayLabel(days[0])}</span>
          <a
            className="font-semibold text-brand underline-offset-4 hover:underline"
            href={`?week=${shift(7)}`}
          >
            Next week →
          </a>
        </nav>
        {deliveryDays.size === 0 ? (
          <p className="text-muted">
            Set your delivery days first, on the{" "}
            <Link className="text-brand underline" href="/kitchen/delivery">
              delivery page
            </Link>
            .
          </p>
        ) : dishes.length === 0 ? (
          <p className="text-muted">Add dishes above, then pick what you serve each day.</p>
        ) : servingDays.length === 0 ? (
          <p className="text-muted">You have no delivery days left in this week.</p>
        ) : (
          <div className="space-y-6">
            {servingDays.map((date) => (
              <DayMenuForm
                key={date}
                date={date}
                label={dayLabel(date)}
                dishes={dishes.map((d) => ({ id: d.id, name: d.name }))}
                selected={(menuRows ?? []).filter((m) => m.served_on === date).map((m) => m.menu_item_id)}
              />
            ))}
          </div>
        )}
        {[...closed].length > 0 && (
          <p className="mt-4 text-sm text-muted">Closed this week: {[...closed].map(dayLabel).join(", ")}.</p>
        )}
        <p className="mt-4 text-sm text-muted">
          Days you deliver:{" "}
          {ISO_WEEKDAYS.filter((d) => deliveryDays.has(d.value))
            .map((d) => d.label)
            .join(", ") || "none yet"}
          .
        </p>
      </Panel>
    </KitchenSubpage>
  );
}
