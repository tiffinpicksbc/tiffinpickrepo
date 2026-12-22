"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { verifyEmailCode } from "@/server/actions/email-code";

/** Shown after a sign-in email is sent: tap the link in it, or type its code here. */
export function EmailCodeForm({ email, next }: { email: string; next: string }) {
  const [state, action, pending] = useActionState(verifyEmailCode, initialFormState);
  return (
    <div className="space-y-4">
      <p role="status" className="rounded-xl bg-brand-soft p-4">
        Check your inbox. We&apos;ve emailed <strong>{email}</strong> a sign-in link and a code. Tap the link,
        or type the code here.
      </p>
      <form action={action} noValidate className="space-y-4">
        <FormMessage state={state} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <Field id="email-code" label="Code from the email" error={state.errors?.code}>
          {(d) => (
            <Input
              id="email-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              required
              className="w-40 text-lg tracking-widest"
              aria-invalid={!!state.errors?.code}
              aria-describedby={d}
            />
          )}
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
