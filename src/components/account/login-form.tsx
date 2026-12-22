"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { sendCustomerMagicLink } from "@/server/actions/account-auth";

export function CustomerLoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(sendCustomerMagicLink, initialFormState);
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft p-4">
        Check your inbox: we&apos;ve sent you a sign-in link. It works once and expires in an hour.
      </p>
    );
  }
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <Field id="account-email" label="Email" error={state.errors?.email}>
        {(d) => (
          <Input
            id="account-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={!!state.errors?.email}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
