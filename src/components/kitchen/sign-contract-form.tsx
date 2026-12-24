"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { signContract } from "@/server/actions/kitchen-contracts";
import { initialFormState } from "@/server/actions/form-state";

/** Signing: the owner types their full name and ticks that they agree. */
export function SignContractForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(signContract, initialFormState);
  const e = state.errors ?? {};
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <Field id="sign-name" label="Your full name" error={e.name}>
        {(d) => (
          <Input
            id="sign-name"
            name="name"
            autoComplete="name"
            maxLength={100}
            defaultValue={value(state, "name") ?? ""}
            aria-invalid={!!e.name}
            aria-describedby={d}
          />
        )}
      </Field>
      <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
        <input
          type="checkbox"
          name="agree"
          className="mt-1 size-5 shrink-0 accent-[#0e6b4f]"
          aria-invalid={!!e.agree}
          aria-describedby={e.agree ? "sign-agree-error" : undefined}
        />
        <span>I have read this agreement and sign it on behalf of my kitchen.</span>
      </label>
      {e.agree && (
        <p id="sign-agree-error" className="text-sm font-medium text-danger">
          {e.agree}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Signing…" : "Sign the agreement"}
      </Button>
    </form>
  );
}
