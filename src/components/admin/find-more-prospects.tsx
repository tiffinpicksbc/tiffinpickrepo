"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { findMoreProspects } from "@/server/actions/admin-prospects";
import { initialFormState } from "@/server/actions/form-state";

/** "Find more": searches the next few cities and adds the tiffin services it finds. */
export function FindMoreProspects() {
  const [state, action, pending] = useActionState(findMoreProspects, initialFormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-4">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Searching… (about 30 seconds)" : "Find more"}
      </Button>
    </form>
  );
}
