"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { setMailingAddress } from "@/server/actions/admin-prospects";
import { initialFormState } from "@/server/actions/form-state";

/** The business mailing address at the foot of every outreach email. */
export function MailingAddressForm({ address }: { address: string | null }) {
  const [state, action, pending] = useActionState(setMailingAddress, initialFormState);
  const error = state.errors?.address;
  return (
    <form action={action} noValidate className="space-y-3">
      <FormMessage state={state} />
      <Field
        id="mailing-address"
        label="Business mailing address"
        hint="Canada's anti-spam law needs one in every email like this. A PO box or virtual mailbox is fine."
        error={error}
      >
        {(d) => (
          <Input
            id="mailing-address"
            name="address"
            maxLength={300}
            defaultValue={state.status === "error" ? (value(state, "address") ?? "") : (address ?? "")}
            aria-invalid={!!error}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          Save address
        </Button>
        {state.status === "success" && <p role="status">{state.message}</p>}
      </div>
    </form>
  );
}
