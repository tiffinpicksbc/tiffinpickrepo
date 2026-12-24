"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PLAN_KINDS } from "@/lib/validation/menu";
import { initialFormState } from "@/server/actions/form-state";
import { savePlanTemplate } from "@/server/actions/admin-plan-templates";

export type PlanTemplateValues = {
  id: string;
  name: string;
  kind: string;
  meals: string;
  whatIsInAMeal: string;
  note: string;
  sortOrder: string;
};

/** Adds a plan template, or changes one (`current`). Kitchens add their own price when they use it. */
export function PlanTemplateForm({ current }: { current?: PlanTemplateValues }) {
  const [state, action, pending] = useActionState(savePlanTemplate, initialFormState);
  const e = state.errors ?? {};
  const p = current ? `tpl-${current.id.slice(0, 8)}` : "tpl-new";
  const v = (key: keyof PlanTemplateValues, fallback = "") => value(state, key) ?? current?.[key] ?? fallback;
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={current?.id ?? ""} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id={`${p}-name`}
          label="Template name"
          hint="Kitchens see this, e.g. “4 weeks, Mon–Fri”."
          error={e.name}
        >
          {(d) => (
            <Input
              id={`${p}-name`}
              name="name"
              maxLength={60}
              defaultValue={v("name")}
              aria-invalid={!!e.name}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id={`${p}-kind`} label="Type" error={e.kind}>
          {(d) => (
            <Select id={`${p}-kind`} name="kind" defaultValue={v("kind", "weekly")} aria-describedby={d}>
              {PLAN_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id={`${p}-meals`} label="Number of meals" error={e.meals}>
          {(d) => (
            <Input
              id={`${p}-meals`}
              name="meals"
              inputMode="numeric"
              defaultValue={v("meals")}
              aria-invalid={!!e.meals}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id={`${p}-note`}
          label="Short note"
          optional
          hint="Under the name, e.g. “20 meals”."
          error={e.note}
        >
          {(d) => (
            <Input
              id={`${p}-note`}
              name="note"
              maxLength={80}
              defaultValue={v("note")}
              aria-invalid={!!e.note}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id={`${p}-order`}
          label="Order in the list"
          optional
          hint="Lower numbers show first."
          error={e.sortOrder}
        >
          {(d) => (
            <Input
              id={`${p}-order`}
              name="sortOrder"
              inputMode="numeric"
              defaultValue={v("sortOrder")}
              aria-invalid={!!e.sortOrder}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field
        id={`${p}-meal`}
        label="What is in each meal"
        hint="A suggestion; each kitchen can change it."
        error={e.whatIsInAMeal}
      >
        {(d) => (
          <Textarea
            id={`${p}-meal`}
            name="whatIsInAMeal"
            maxLength={300}
            defaultValue={v("whatIsInAMeal")}
            aria-invalid={!!e.whatIsInAMeal}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : current ? "Save template" : "Add template"}
        </Button>
        <p role="status" className="min-h-6 text-sm font-semibold text-brand">
          {state.status === "success" ? state.message : ""}
        </p>
      </div>
    </form>
  );
}
