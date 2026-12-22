import { allergenLabel } from "@/lib/constants/allergens";
import { shortCityLabel } from "@/lib/constants/cities";
import { labelFor, PICKABLE_DIETS } from "@/lib/constants/options";
import { formatCents, ISO_WEEKDAYS, PLAN_KINDS } from "@/lib/validation/menu";
import type { createSessionClient } from "@/server/supabase/session";

type Supabase = Awaited<ReturnType<typeof createSessionClient>>;

/** Read-only view of what a kitchen lists (menu, plans, delivery), for admins checking it before and after approval. */
export async function KitchenListing({
  supabase,
  kitchen,
}: {
  supabase: Supabase;
  kitchen: { id: string; delivery_fee_cents: number; min_order_cents: number; daily_capacity: number | null };
}) {
  const [{ data: dishes }, { data: plans }, { data: zones }, { data: days }] = await Promise.all([
    supabase
      .from("menu_items")
      .select("id, name, diets, allergens_contains, allergens_may_contain")
      .eq("vendor_id", kitchen.id)
      .is("deleted_at", null)
      .order("sort_order"),
    supabase
      .from("plans")
      .select("id, kind, name, meals, price_cents, active")
      .eq("vendor_id", kitchen.id)
      .is("deleted_at", null)
      .order("created_at"),
    supabase.from("vendor_zones").select("city").eq("vendor_id", kitchen.id),
    supabase
      .from("vendor_delivery_days")
      .select("weekday, window_start, window_end")
      .eq("vendor_id", kitchen.id)
      .order("weekday"),
  ]);
  const list = (values: string[]) => values.map(allergenLabel).join(", ").toLowerCase();

  return (
    <section
      aria-labelledby="listing-heading"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="listing-heading" className="mb-4 text-xl font-bold">
        Menu, plans and delivery
      </h2>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="font-semibold">Delivers to</dt>
        <dd>{(zones ?? []).map((z) => shortCityLabel(z.city)).join(", ") || "Not set"}</dd>
        <dt className="font-semibold">Days</dt>
        <dd>
          {(days ?? [])
            .map(
              (d) =>
                `${ISO_WEEKDAYS[d.weekday - 1].short} ${d.window_start.slice(0, 5)}–${d.window_end.slice(0, 5)}`,
            )
            .join(", ") || "Not set"}
        </dd>
        <dt className="font-semibold">Fee and minimum</dt>
        <dd>
          {formatCents(kitchen.delivery_fee_cents)} delivery · {formatCents(kitchen.min_order_cents)} minimum
          · {kitchen.daily_capacity ? `up to ${kitchen.daily_capacity} meals a day` : "no daily limit"}
        </dd>
      </dl>
      <h3 className="mt-6 mb-2 font-semibold">Dishes ({(dishes ?? []).length})</h3>
      {(dishes ?? []).length === 0 ? (
        <p className="text-sm text-muted">None yet.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {(dishes ?? []).map((d) => (
            <li key={d.id}>
              <span className="font-medium">{d.name}</span>
              <span className="text-muted">
                {" "}
                · {d.diets.map((x) => labelFor(PICKABLE_DIETS, x)).join(", ")}
                {d.allergens_contains.length > 0 && ` · contains ${list(d.allergens_contains)}`}
                {d.allergens_may_contain.length > 0 && ` · may contain ${list(d.allergens_may_contain)}`}
                {d.allergens_contains.length + d.allergens_may_contain.length === 0 &&
                  " · no allergens listed"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-6 mb-2 font-semibold">Plans ({(plans ?? []).length})</h3>
      {(plans ?? []).length === 0 ? (
        <p className="text-sm text-muted">None yet.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {(plans ?? []).map((p) => (
            <li key={p.id}>
              <span className="font-medium">{p.name}</span>
              <span className="text-muted">
                {" "}
                · {labelFor(PLAN_KINDS, p.kind)} · {p.meals} meals · {formatCents(p.price_cents)}
                {!p.active && " · paused"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
