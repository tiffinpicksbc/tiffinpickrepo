"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { addAdjustment } from "@/server/actions/issues";

function Done({ message }: { message?: string }) {
  return message ? (
    <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
      {message}
    </p>
  ) : null;
}

export function AdjustmentForm({
  vendorId,
  orderId,
  formKey,
}: {
  vendorId: string;
  orderId?: string;
  /** A fresh UUID per page view. */
  formKey: string;
}) {
  const [state, action, pending] = useActionState(addAdjustment, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      {state.status === "success" && <Done message={state.message} />}
      <input type="hidden" name="vendorId" value={vendorId} />
      <input type="hidden" name="key" value={formKey} />
      {orderId && <input type="hidden" name="orderId" value={orderId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="adj-direction" label="Type">
          {(d) => (
            <Select id="adj-direction" name="direction" defaultValue="deduct" aria-describedby={d}>
              <option value="deduct">Take back from the kitchen</option>
              <option value="credit">Pay to the kitchen</option>
            </Select>
          )}
        </Field>
        <Field id="adj-amount" label="Amount (CAD)" error={e.amount}>
          {(d) => (
            <Input
              id="adj-amount"
              name="amount"
              inputMode="decimal"
              aria-invalid={!!e.amount}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field id="adj-note" label="Reason (the kitchen sees it)" error={e.note}>
        {(d) => <Input id="adj-note" name="note" aria-invalid={!!e.note} aria-describedby={d} />}
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Record"}
      </Button>
    </form>
  );
}
