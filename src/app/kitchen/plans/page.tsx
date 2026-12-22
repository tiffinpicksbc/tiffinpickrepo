import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanForm } from "@/components/kitchen/menu-forms";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { centsToField, formatCents, PLAN_KINDS } from "@/lib/validation/menu";
import { labelFor } from "@/lib/constants/options";
import { updatePlanStatus } from "@/server/actions/kitchen-menu";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Plans" };

export default function PlansPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Plans />
    </Suspense>
  );
}

async function Plans() {
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase
    .from("plans")
    .select("id, kind, name, what_is_in_a_meal, meals, price_cents, active")
    .eq("vendor_id", kitchen.id)
    .is("deleted_at", null)
    .order("created_at");
  const plans = data ?? [];

  return (
    <KitchenSubpage
      title="Plans"
      intro="Customers pay for a plan up front: a set number of meals at one price. Offer a trial so new customers can try you."
    >
      <Panel id="plans-heading" title={`Your plans (${plans.length})`}>
        {plans.length === 0 ? (
          <p className="text-muted">No plans yet. Add your first one below.</p>
        ) : (
          <ul className="divide-y divide-line">
            {plans.map((plan) => (
              <li key={plan.id} className="py-4">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">
                      {plan.name}
                      {!plan.active && <span className="ml-2 text-sm font-normal text-muted">(paused)</span>}
                    </span>
                    <span className="text-sm text-muted">
                      {labelFor(PLAN_KINDS, plan.kind)} · {plan.meals} {plan.meals === 1 ? "meal" : "meals"} ·{" "}
                      {formatCents(plan.price_cents)} (
                      {formatCents(Math.round(plan.price_cents / plan.meals))} a meal)
                    </span>
                  </summary>
                  <div className="mt-4 space-y-4">
                    <PlanForm
                      current={{
                        id: plan.id,
                        kind: plan.kind,
                        name: plan.name,
                        whatIsInAMeal: plan.what_is_in_a_meal,
                        meals: String(plan.meals),
                        price: centsToField(plan.price_cents),
                      }}
                    />
                    <div className="flex flex-wrap gap-3">
                      <form action={updatePlanStatus}>
                        <input type="hidden" name="id" value={plan.id} />
                        <input type="hidden" name="active" value={plan.active ? "false" : "true"} />
                        <Button type="submit" variant="secondary">
                          {plan.active ? `Pause ${plan.name}` : `Offer ${plan.name} again`}
                        </Button>
                      </form>
                      <form action={updatePlanStatus}>
                        <input type="hidden" name="id" value={plan.id} />
                        <input type="hidden" name="remove" value="true" />
                        <Button type="submit" variant="secondary">
                          Remove {plan.name}
                        </Button>
                      </form>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-muted">
          Changing a price only affects new orders. Customers who already paid keep their plan.
        </p>
      </Panel>
      <Panel id="add-plan-heading" title="Add a plan">
        <PlanForm />
      </Panel>
    </KitchenSubpage>
  );
}
