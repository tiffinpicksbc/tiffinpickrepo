"use client";

import { useActionState } from "react";
import { EmailCodeForm } from "@/components/forms/email-code-form";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { sendCustomerMagicLink } from "@/server/actions/account-auth";

export function CustomerLoginForm({
  next,
  submitLabel,
  mode,
}: {
  next: string;
  submitLabel?: string;
  /** "login": never makes a new account (the sign-up box's "Already signed up? Log in"). */
  mode?: "login";
}) {
  const [state, action, pending] = useActionState(sendCustomerMagicLink, initialFormState);
  if (state.status === "success" && typeof state.values?.email === "string") {
    return <EmailCodeForm email={state.values.email} next={next} />;
  }
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      {mode && <input type="hidden" name="mode" value={mode} />}
      <Field id="account-email" label="Email" error={state.errors?.email}>
        {(d) => (
          <Input
            id="account-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={typeof state.values?.email === "string" ? state.values.email : undefined}
            aria-invalid={!!state.errors?.email}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : (submitLabel ?? "Email me a sign-in link and code")}
      </Button>
    </form>
  );
}
