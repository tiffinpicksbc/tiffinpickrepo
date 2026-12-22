"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { RATINGS } from "@/lib/validation/reviews";
import { initialFormState } from "@/server/actions/form-state";
import { reviewOrder } from "@/server/actions/reviews";

type Existing = { taste: number; portion: number; onTime: number; comment: string } | null;

export function ReviewForm({ orderId, existing }: { orderId: string; existing: Existing }) {
  const [state, action, pending] = useActionState(reviewOrder, initialFormState);
  const e = state.errors ?? {};
  const current = (name: (typeof RATINGS)[number]["name"]) =>
    value(state, name) ?? (existing ? String(existing[name]) : "");
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
          {state.message}
        </p>
      )}
      <input type="hidden" name="orderId" value={orderId} />
      {RATINGS.map((r) => (
        <fieldset key={r.name} aria-describedby={e[r.name] ? `${r.name}-error` : undefined}>
          <legend className="text-sm font-semibold">{r.label}</legend>
          <div className="mt-1 flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-line font-semibold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name={r.name}
                  value={n}
                  defaultChecked={current(r.name) === String(n)}
                  className="sr-only"
                  aria-label={`${r.label} ${n} out of 5`}
                />
                {n}
              </label>
            ))}
          </div>
          {e[r.name] && (
            <p id={`${r.name}-error`} className="mt-1 text-sm text-danger">
              {e[r.name]}
            </p>
          )}
        </fieldset>
      ))}
      <Field
        id="review-comment"
        label="Your review"
        optional
        hint="Shown on the kitchen's page without your name."
        error={e.comment}
      >
        {(d) => (
          <Textarea
            id="review-comment"
            name="comment"
            rows={3}
            defaultValue={value(state, "comment") ?? existing?.comment ?? ""}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : existing ? "Update review" : "Post review"}
      </Button>
    </form>
  );
}
