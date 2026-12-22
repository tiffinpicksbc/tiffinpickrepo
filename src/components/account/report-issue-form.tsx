"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { ISSUE_KINDS } from "@/lib/validation/issues";
import { initialFormState } from "@/server/actions/form-state";
import { reportIssue } from "@/server/actions/issues";

export function ReportIssueForm({ orderId, deliveryId }: { orderId: string; deliveryId: string }) {
  const [state, action, pending] = useActionState(reportIssue, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <Field id="issue-kind" label="What went wrong?" error={e.kind}>
        {(d) => (
          <Select
            id="issue-kind"
            name="kind"
            required
            defaultValue={value(state, "kind") ?? ""}
            aria-invalid={!!e.kind}
            aria-describedby={d}
          >
            <option value="">Choose…</option>
            {ISSUE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="issue-description" label="Tell us what happened" error={e.description}>
        {(d) => (
          <Textarea
            id="issue-description"
            name="description"
            rows={4}
            required
            defaultValue={value(state, "description") ?? ""}
            aria-invalid={!!e.description}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id="issue-photo"
        label="Photo"
        optional
        hint="A photo helps us sort it out quickly."
        error={e.photo}
      >
        {(d) => (
          <input
            id="issue-photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            aria-invalid={!!e.photo}
            aria-describedby={d}
            className="block w-full text-sm file:mr-3 file:rounded-xl file:border file:border-line file:bg-surface file:px-4 file:py-2 file:font-semibold"
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send report"}
      </Button>
      <p className="text-sm text-muted">
        Your report goes to the kitchen, which decides what to do under its own policy and answers you by
        email. If something made you unwell, get medical help first.
      </p>
    </form>
  );
}
