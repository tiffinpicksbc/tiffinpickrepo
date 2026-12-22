"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { KITCHEN_DECISIONS } from "@/lib/validation/kitchen";
import { decideKitchen, reviewDocument } from "@/server/actions/admin-kitchens";
import { initialFormState } from "@/server/actions/form-state";

export function DocumentReviewForm({
  documentId,
  kind,
  expiresOn,
}: {
  documentId: string;
  kind: string;
  expiresOn: string | null;
}) {
  const [state, action, pending] = useActionState(reviewDocument, initialFormState);
  const e = state.errors ?? {};
  const id = documentId.slice(0, 8);
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="documentId" value={documentId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`exp-${id}`}
          label="Expiry date"
          hint={kind === "health_permit" ? "As printed on the permit. Required to accept." : undefined}
          error={e.expiresOn}
        >
          {(d) => (
            <Input
              id={`exp-${id}`}
              name="expiresOn"
              type="date"
              defaultValue={value(state, "expiresOn") ?? expiresOn ?? ""}
              aria-invalid={!!e.expiresOn}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id={`note-${id}`}
          label="Note to the kitchen"
          optional
          hint="Required when sending it back."
          error={e.note}
        >
          {(d) => (
            <Input
              id={`note-${id}`}
              name="note"
              maxLength={500}
              defaultValue={value(state, "note") ?? ""}
              aria-invalid={!!e.note}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" name="decision" value="accepted" disabled={pending}>
          Accept
        </Button>
        <Button type="submit" name="decision" value="rejected" variant="secondary" disabled={pending}>
          Send back
        </Button>
        <p role="status" className="text-sm font-semibold text-brand">
          {state.status === "success" ? state.message : ""}
        </p>
      </div>
    </form>
  );
}

export function KitchenDecisionForm({ vendorId }: { vendorId: string }) {
  const [state, action, pending] = useActionState(decideKitchen, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="vendorId" value={vendorId} />
      <Field id="decision" label="Decision" error={e.decision}>
        {(d) => (
          <Select
            id="decision"
            name="decision"
            defaultValue={value(state, "decision") ?? "approved"}
            aria-describedby={d}
          >
            {KITCHEN_DECISIONS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field id="decision-note" label="Note to the kitchen" hint="Required unless approving." error={e.note}>
        {(d) => (
          <Textarea
            id="decision-note"
            name="note"
            maxLength={1000}
            defaultValue={value(state, "note") ?? ""}
            aria-invalid={!!e.note}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save decision"}
        </Button>
        <p role="status" className="text-sm font-semibold text-brand">
          {state.status === "success" ? state.message : ""}
        </p>
      </div>
    </form>
  );
}
