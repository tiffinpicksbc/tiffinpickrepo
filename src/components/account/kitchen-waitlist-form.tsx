"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/server/actions/form-state";
import { joinKitchenWaitlist } from "@/server/actions/kitchen-waitlist";

export function JoinKitchenWaitlist({ planId, path }: { planId: string; path: string }) {
  const [state, action, pending] = useActionState(joinKitchenWaitlist, initialFormState);
  if (state.status === "success") {
    return (
      <p role="status" className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="planId" value={planId} />
      <input type="hidden" name="path" value={path} />
      <Button type="submit" disabled={pending}>
        {pending ? "Joining…" : "Join the waitlist"}
      </Button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
