"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { sendAdminMagicLink } from "@/server/actions/admin-auth";
import { initialFormState } from "@/server/actions/form-state";

export function LoginForm() {
  const [state, action, pending] = useActionState(sendAdminMagicLink, initialFormState);

  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-surface p-4">
        If that email belongs to an admin, a sign-in link is on its way. Check your inbox.
      </p>
    );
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
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
