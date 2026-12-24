import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanTemplateForm } from "@/components/admin/plan-template-form";
import { Button } from "@/components/ui/button";
import { labelFor } from "@/lib/constants/options";
import { PLAN_KINDS } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";
import { setPlanTemplateActive } from "@/server/actions/admin-plan-templates";

export const metadata: Metadata = { title: "Plan templates" };

export default function PlanTemplatesPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <PlanTemplates />
    </Suspense>
  );
}

async function PlanTemplates() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("plan_templates")
    .select("id, name, kind, meals, what_is_in_a_meal, note, sort_order, active")
    .order("sort_order")
    .order("name");
  const templates = data ?? [];
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Plan templates</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Ready-made plans every kitchen can start from on its Plans page. A kitchen picks one, adds its own
          price and can change anything. Changing or hiding a template never changes plans kitchens already
          made.
        </p>
      </div>

      <section
        aria-labelledby="templates-list"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="templates-list" className="mb-4 text-xl font-bold">
          Templates ({templates.filter((t) => t.active).length} shown to kitchens)
        </h2>
        <ul className="divide-y divide-line">
          {templates.map((t) => (
            <li key={t.id} className="py-4">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {t.name}
                    {!t.active && <span className="ml-2 text-sm font-normal text-muted">(hidden)</span>}
                  </span>
                  <span className="text-sm text-muted">
                    {labelFor(PLAN_KINDS, t.kind)}, {t.meals} {t.meals === 1 ? "meal" : "meals"}
                  </span>
                </summary>
                <div className="mt-4 space-y-4">
                  <PlanTemplateForm
                    current={{
                      id: t.id,
                      name: t.name,
                      kind: t.kind,
                      meals: String(t.meals),
                      whatIsInAMeal: t.what_is_in_a_meal,
                      note: t.note ?? "",
                      sortOrder: String(t.sort_order),
                    }}
                  />
                  <form action={setPlanTemplateActive}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="active" value={t.active ? "false" : "true"} />
                    <Button type="submit" variant="secondary">
                      {t.active ? `Hide ${t.name} from kitchens` : `Show ${t.name} to kitchens`}
                    </Button>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="new-template"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="new-template" className="mb-4 text-xl font-bold">
          Add a template
        </h2>
        <PlanTemplateForm />
      </section>
    </div>
  );
}
