"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { checkAllProspects } from "@/server/actions/admin-prospects";
import { initialFormState } from "@/server/actions/form-state";

/** "Check all websites": reads the next few prospects' websites and fills in missing phones and emails. */
export function CheckAllProspects() {
  const [state, action, pending] = useActionState(checkAllProspects, initialFormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-4">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Checking… (up to 30 seconds)" : "Check all websites"}
      </Button>
    </form>
  );
}
