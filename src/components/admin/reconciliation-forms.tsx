"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/server/actions/form-state";
import { resolveFinding } from "@/server/actions/reconciliation";

export function ResolveFinding({ findingId }: { findingId: string }) {
  const [state, action, pending] = useActionState(resolveFinding, initialFormState);
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="findingId" value={findingId} />
      <label className="text-sm">
        <span className="block font-semibold">What you found or did</span>
        <input
          name="note"
          required
          minLength={3}
          maxLength={500}
          aria-invalid={!!state.errors?.note}
          className="mt-1 w-72 max-w-full rounded-xl border border-line px-3 py-2"
        />
      </label>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Mark checked"}
      </Button>
      {state.status === "error" && <p className="w-full text-sm text-danger">{state.message}</p>}
    </form>
  );
}
