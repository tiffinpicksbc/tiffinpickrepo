"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/server/actions/form-state";
import { approvePayout, skipPayout } from "@/server/actions/payouts";

function Done({ message }: { message?: string }) {
  return (
    <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
      {message}
    </p>
  );
}

export function PayoutDecision({ payoutId, amount }: { payoutId: string; amount: string }) {
  const [approved, approve, approving] = useActionState(approvePayout, initialFormState);
  const [skipped, skip, skipping] = useActionState(skipPayout, initialFormState);
  if (approved.status === "success") return <Done message={approved.message} />;
  if (skipped.status === "success") return <Done message={skipped.message} />;
  return (
    <div className="space-y-3">
      <FormMessage state={approved} />
      <form action={approve}>
        <input type="hidden" name="payoutId" value={payoutId} />
        <Button type="submit" disabled={approving || skipping}>
          {approving ? "Paying…" : `Approve and pay ${amount}`}
        </Button>
      </form>
      <form action={skip} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="payoutId" value={payoutId} />
        <label className="text-sm">
          <span className="block font-semibold">Reason to skip</span>
          <input
            name="note"
            maxLength={300}
            aria-invalid={!!skipped.errors?.note}
            className="mt-1 rounded-xl border border-line px-3 py-2"
          />
        </label>
        <Button type="submit" variant="secondary" disabled={approving || skipping}>
          Skip
        </Button>
        {skipped.status === "error" && <p className="w-full text-sm text-danger">{skipped.message}</p>}
      </form>
    </div>
  );
}
