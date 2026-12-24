"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/server/actions/form-state";
import { deleteMyAccount } from "@/server/actions/delete-account";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteMyAccount, initialFormState);
  const error = state.errors?.confirm;
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="confirm"
          className="mt-1 size-5"
          aria-invalid={!!error}
          aria-describedby={error ? "confirm-error" : undefined}
        />
        <span>I understand my account and details will be deleted for good.</span>
      </label>
      {error && (
        <p id="confirm-error" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        className="border-danger text-danger hover:border-danger"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
