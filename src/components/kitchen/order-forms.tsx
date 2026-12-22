"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import { acceptOrder, declineOrder, retryDeclineRefund } from "@/server/actions/kitchen-orders";

function Result({ state }: { state: FormState }) {
  return (
    <p role="status" className="text-sm font-semibold text-brand empty:hidden">
      {state.status === "success" ? state.message : ""}
    </p>
  );
}

/** Accept and Decline for one new order. Declining asks for a reason the customer will read. */
export function OrderDecision({ orderId, code }: { orderId: string; code: string }) {
  const [accepted, accept, accepting] = useActionState(acceptOrder, initialFormState);
  const [declined, decline, declining] = useActionState(declineOrder, initialFormState);
  const e = declined.errors ?? {};
  const fieldId = `decline-${code}`;
  return (
    <div className="space-y-3">
      <FormMessage state={accepted} />
      <Result state={accepted} />
      <Result state={declined} />
      <div className="flex flex-wrap items-start gap-3">
        <form action={accept}>
          <input type="hidden" name="orderId" value={orderId} />
          <Button type="submit" disabled={accepting || declining}>
            Accept {code}
          </Button>
        </form>
        <details className="min-w-0 flex-1 basis-64" open={declined.status === "error"}>
          <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-line px-5 font-semibold hover:border-ink">
            Decline {code}
          </summary>
          <form action={decline} noValidate className="mt-3 space-y-3">
            {declined.status === "error" && !declined.errors && <FormMessage state={declined} />}
            <input type="hidden" name="orderId" value={orderId} />
            <Field
              id={fieldId}
              label="Reason for the customer"
              hint="They get a full refund and see this reason."
              error={e.reason}
            >
              {(d) => (
                <Textarea
                  id={fieldId}
                  name="reason"
                  required
                  minLength={3}
                  maxLength={300}
                  defaultValue={value(declined, "reason") ?? ""}
                  aria-invalid={!!e.reason}
                  aria-describedby={d}
                />
              )}
            </Field>
            <Button type="submit" variant="dark" disabled={accepting || declining}>
              Decline and refund
            </Button>
          </form>
        </details>
      </div>
    </div>
  );
}

/** Asks Stripe again for a declined order's refund. */
export function RetryRefund({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(retryDeclineRefund, initialFormState);
  return (
    <form action={action} className="space-y-2">
      <FormMessage state={state} />
      <Result state={state} />
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" variant="secondary" disabled={pending}>
        Try the refund again
      </Button>
    </form>
  );
}
