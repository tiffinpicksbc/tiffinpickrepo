import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlanForm } from "@/components/kitchen/menu-forms";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { centsToField, formatCents, PLAN_KINDS } from "@/lib/validation/menu";
import { labelFor } from "@/lib/constants/options";
import { updatePlanStatus } from "@/server/actions/kitchen-menu";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Plans templateId={template} />
    </Suspense>
  );
}

async function Plans({ templateId }: { templateId?: string }) {
  const { supabase, kitchen } = await requireMyKitchen();
  // Templates the founder manages at /admin/plan-templates (active ones only, through RLS).
  const { data: templateRows } = await supabase
    .from("plan_templates")
    .select("id, name, kind, meals, what_is_in_a_meal, note")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  const templates = templateRows ?? [];
  const template = templates.find((t) => t.id === templateId);
  const { data } = await supabase
    .from("plans")
    .select("id, kind, name, what_is_in_a_meal, meals, price_cents, active, styles, protein_grams")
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
                        styles: plan.styles,
                        proteinGrams: plan.protein_grams ? String(plan.protein_grams) : "",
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
      <Panel id="templates-heading" title="Start from a ready-made plan">
        <p className="mb-4 text-muted">
          Pick one and it fills in the form below. You only add your price, and you can change anything.
        </p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {templates.map((t) => (
            <li key={t.id}>
              <Link
                href={`/kitchen/plans?template=${t.id}#add-plan-heading`}
                aria-current={t.id === template?.id ? "true" : undefined}
                className="flex min-h-14 flex-col justify-center rounded-xl border border-line px-4 py-2 hover:border-brand aria-[current]:border-brand aria-[current]:bg-brand-soft"
              >
                <span className="font-semibold">{t.name}</span>
                {t.note && <span className="text-sm text-muted">{t.note}</span>}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/kitchen/plans#add-plan-heading"
              className="flex min-h-14 flex-col justify-center rounded-xl border border-dashed border-line px-4 py-2 hover:border-brand"
            >
              <span className="font-semibold">Make your own</span>
              <span className="text-sm text-muted">Your own name, meals and price</span>
            </Link>
          </li>
        </ul>
      </Panel>
      <Panel id="add-plan-heading" title="Add a plan">
        {template && (
          <p className="mb-4 rounded-xl bg-brand-soft p-3">
            Filled in from <strong>{template.name}</strong>. Add your price, check the rest, then press Add
            plan.
          </p>
        )}
        <PlanForm
          key={template?.id ?? "own"}
          current={
            template && {
              kind: template.kind,
              name: template.name,
              whatIsInAMeal: template.what_is_in_a_meal,
              meals: String(template.meals),
              price: "",
            }
          }
        />
      </Panel>
    </KitchenSubpage>
  );
}
