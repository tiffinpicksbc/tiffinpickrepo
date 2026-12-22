"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { leaveTiffinPicks } from "@/server/actions/kitchen-leaving";

/** Last delivery day, an optional reason and a confirmation. */
export function LeaveForm({
  minDay,
  maxDay,
  suggested,
  notice,
}: {
  minDay: string;
  maxDay: string;
  suggested: string;
  notice: number;
}) {
  const [state, action, pending] = useActionState(leaveTiffinPicks, initialFormState);
  const e = state.errors ?? {};
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <Field
        id="last-day"
        label="Last delivery day"
        hint={`At least ${notice} days from today. You deliver every meal up to and including this day.`}
        error={e.lastDay}
      >
        {(d) => (
          <Input
            id="last-day"
            name="lastDay"
            type="date"
            required
            min={minDay}
            max={maxDay}
            defaultValue={(value(state, "lastDay") as string | undefined) ?? suggested}
            aria-invalid={!!e.lastDay}
            aria-describedby={d}
            className="w-auto"
          />
        )}
      </Field>
      <Field id="reason" label="Why you're leaving" optional hint="Only our team sees this." error={e.reason}>
        {(d) => (
          <Textarea
            id="reason"
            name="reason"
            rows={3}
            maxLength={500}
            defaultValue={(value(state, "reason") as string | undefined) ?? ""}
            aria-invalid={!!e.reason}
            aria-describedby={d}
          />
        )}
      </Field>
      <div>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="confirm"
            className="mt-1 size-4 accent-[#0e6b4f]"
            aria-invalid={!!e.confirm}
            aria-describedby={e.confirm ? "confirm-error" : undefined}
          />
          <span>
            I understand that meals after my last day are cancelled and refunded to customers, and the refunds
            come off my payouts.
          </span>
        </label>
        {e.confirm && (
          <p id="confirm-error" className="mt-1 text-sm font-semibold text-danger">
            {e.confirm}
          </p>
        )}
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Leaving…" : "Leave Tiffin Picks"}
      </Button>
    </form>
  );
}
