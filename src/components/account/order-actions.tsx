"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import { cancelOrder, pauseOrder, resumeOrder, skipMeal } from "@/server/actions/order-changes";

function Done({ state }: { state: FormState }) {
  if (state.status !== "success" || !state.message) return null;
  return (
    <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
      {state.message}
    </p>
  );
}

export function SkipMealButton({
  orderId,
  deliveryId,
  label,
}: {
  orderId: string;
  deliveryId: string;
  label: string;
}) {
  const [state, action, pending] = useActionState(skipMeal, initialFormState);
  return (
    <form action={action} className="mt-2 space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <FormMessage state={state} />
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        aria-label={`Skip ${label}`}
        className="min-h-9 px-3 py-1 text-sm"
      >
        {pending ? "Skipping…" : "Skip"}
      </Button>
    </form>
  );
}

type Props = {
  orderId: string;
  status: string;
  refundIfCancelled: string | null;
  refundPending: boolean;
  /** With notice (an accepted plan): the last meal day that still comes if cancelled now, and how many meals. */
  keepsUntil?: string | null;
  keptMeals?: number;
  today: string;
  maxDate: string;
  /** A catering booking is one event: it can be cancelled but not paused. */
  catering?: boolean;
  /** When changes close, e.g. "12 hours". */
  cutoff: string;
};

/** Pause, resume and cancel, as the order's status allows. */
export function OrderActions({
  orderId,
  status,
  refundIfCancelled,
  refundPending,
  keepsUntil = null,
  keptMeals = 0,
  today,
  maxDate,
  catering = false,
  cutoff,
}: Props) {
  const [pauseState, pause, pausing] = useActionState(pauseOrder, initialFormState);
  const [resumeState, resume, resuming] = useActionState(resumeOrder, initialFormState);
  const [cancelState, cancel, cancelling] = useActionState(cancelOrder, initialFormState);

  if (refundPending) {
    return (
      <form action={cancel} className="space-y-3">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="confirm" value="on" />
        <FormMessage state={cancelState} />
        <Done state={cancelState} />
        <p>Your order is cancelled and your refund is still being processed.</p>
        <Button type="submit" disabled={cancelling}>
          {cancelling ? "Retrying…" : "Retry refund"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <Done state={pauseState} />
      <Done state={resumeState} />
      <Done state={cancelState} />
      {status === "active" && !catering && (
        <form action={pause} className="space-y-2">
          <input type="hidden" name="orderId" value={orderId} />
          <FormMessage state={pauseState} />
          <p className="text-sm text-muted">
            Going away? Pause and your remaining meals wait for you. Meals within the next {cutoff} still
            come.
          </p>
          <Button type="submit" variant="secondary" disabled={pausing}>
            {pausing ? "Pausing…" : "Pause plan"}
          </Button>
        </form>
      )}
      {status === "paused" && (
        <form action={resume} noValidate className="space-y-3">
          <input type="hidden" name="orderId" value={orderId} />
          <FormMessage state={resumeState} />
          <Field id="resume-from" label="Start again on or after" error={resumeState.errors?.from}>
            {(d) => (
              <Input
                id="resume-from"
                name="from"
                type="date"
                min={today}
                max={maxDate}
                defaultValue={today}
                required
                aria-describedby={d}
              />
            )}
          </Field>
          <Button type="submit" disabled={resuming}>
            {resuming ? "Resuming…" : "Resume plan"}
          </Button>
        </form>
      )}
      {refundIfCancelled && (
        <form action={cancel} noValidate className="space-y-3 border-t border-line pt-6">
          <input type="hidden" name="orderId" value={orderId} />
          <FormMessage state={cancelState} />
          <p className="text-sm text-muted">
            {keepsUntil
              ? `If you cancel now, your ${keptMeals === 1 ? "meal" : `${keptMeals} meals`} up to ${keepsUntil} still ${keptMeals === 1 ? "comes" : "come"}: the kitchen is paid for them already. The meals after that are refunded: ${refundIfCancelled}.`
              : `Cancelling stops every meal that isn't on its way yet and refunds them: ${refundIfCancelled}.`}
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="confirm"
              className="mt-1 size-4"
              aria-invalid={!!cancelState.errors?.confirm}
              aria-describedby={cancelState.errors?.confirm ? "cancel-confirm-error" : undefined}
            />
            {keepsUntil
              ? `Yes, cancel this plan after ${keepsUntil} and refund ${refundIfCancelled}.`
              : `Yes, cancel this order and refund ${refundIfCancelled}.`}
          </label>
          {cancelState.errors?.confirm && (
            <p id="cancel-confirm-error" className="text-sm text-danger">
              {cancelState.errors.confirm}
            </p>
          )}
          <Button type="submit" variant="secondary" disabled={cancelling} className="text-danger">
            {cancelling ? "Cancelling…" : "Cancel order"}
          </Button>
        </form>
      )}
    </div>
  );
}
