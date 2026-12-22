"use client";

import { useActionState } from "react";
import { EmailCodeForm } from "@/components/forms/email-code-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { sendAdminMagicLink } from "@/server/actions/admin-auth";
import { initialFormState } from "@/server/actions/form-state";

export function LoginForm() {
  const [state, action, pending] = useActionState(sendAdminMagicLink, initialFormState);

  if (state.status === "success" && typeof state.values?.email === "string") {
    return <EmailCodeForm email={state.values.email} next={"/admin"} />;
  }

  return (
    <form action={action} noValidate className="space-y-4">
      {state.message && (
        <p role="alert" className="text-danger">
          {state.message}
        </p>
      )}
      <Field id="admin-email" label="Email" error={state.errors?.email}>
        {(d) => (
          <Input
            id="admin-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={!!state.errors?.email}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link and code"}
      </Button>
    </form>
  );
}
