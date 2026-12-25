"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { saveRuleBook } from "@/server/actions/rule-book";

/** The rule book's text with its {placeholders}; saving makes a new version. */
export function RuleBookForm({ body }: { body: string }) {
  const [state, action, pending] = useActionState(saveRuleBook, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold">
          {state.message}
        </p>
      )}
      <Field
        id="rule-book-body"
        label="Rule book text"
        hint="A blank line starts a new part. Lines starting with a number and a dot are headings; lines starting with - are points."
        error={e.body}
      >
        {(d) => (
          <Textarea
            id="rule-book-body"
            name="body"
            rows={24}
            defaultValue={state.status === "error" ? (value(state, "body") ?? body) : body}
            aria-invalid={!!e.body}
            aria-describedby={d}
            className="font-mono text-sm"
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save as a new version"}
      </Button>
    </form>
  );
}
