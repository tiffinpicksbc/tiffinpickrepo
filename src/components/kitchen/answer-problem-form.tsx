"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { answerIssue } from "@/server/actions/issues";

/** The kitchen's answer to a problem: a refund up to the meal's price, or none with a note. */
export function AnswerProblemForm({ issueId, maxRefund }: { issueId: string; maxRefund: string }) {
  const [state, action, pending] = useActionState(answerIssue, initialFormState);
  const e = state.errors ?? {};
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} noValidate className="mt-3 space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="issueId" value={issueId} />
      <Field
        id={`refund-${issueId}`}
        label="Refund (CAD)"
        hint={`0 for no refund. At most ${maxRefund}, this meal's price. Our commission on it is refunded too.`}
        error={e.refund}
      >
        {(d) => (
          <Input
            id={`refund-${issueId}`}
            name="refund"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={value(state, "refund") ?? ""}
            aria-invalid={!!e.refund}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id={`note-${issueId}`}
        label="Note to the customer"
        hint="Needed when there is no refund."
        error={e.note}
      >
        {(d) => (
          <Textarea
            id={`note-${issueId}`}
            name="note"
            rows={3}
            maxLength={1000}
            defaultValue={value(state, "note") ?? ""}
            aria-invalid={!!e.note}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send answer"}
      </Button>
    </form>
  );
}
