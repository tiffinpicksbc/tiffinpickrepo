"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { PhoneInput } from "@/components/ui/phone-input";
import { initialFormState } from "@/server/actions/form-state";
import { acceptCateringQuote } from "@/server/actions/catering";

/** Delivery details for the event, then Stripe Checkout for the full amount. */
export function AcceptQuoteForm({
  quoteId,
  defaultName,
  totalLabel,
}: {
  quoteId: string;
  defaultName: string;
  totalLabel: string;
}) {
  const [state, action, pending] = useActionState(acceptCateringQuote, initialFormState);
  const e = state.errors ?? {};
  const v = (key: string, fallback = "") => value(state, key) ?? fallback;
  const id = (name: string) => `${name}-${quoteId}`;
  return (
    <form action={action} noValidate className="mt-4 space-y-4 border-t border-line pt-4">
      <FormMessage state={state} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id("name")} label="Name for the delivery" error={e.name}>
          {(d) => (
            <Input
              id={id("name")}
              name="name"
              autoComplete="name"
              required
              defaultValue={v("name", defaultName)}
              aria-invalid={!!e.name}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id={id("phone")} label="Phone" hint="For the kitchen on the day." error={e.phone}>
          {(d) => (
            <PhoneInput
              id={id("phone")}
              name="phone"
              required
              defaultValue={v("phone")}
              aria-invalid={!!e.phone}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field id={id("address")} label="Event address" hint="Street, unit and buzzer." error={e.address}>
        {(d) => (
          <Input
            id={id("address")}
            name="address"
            autoComplete="street-address"
            required
            defaultValue={v("address")}
            aria-invalid={!!e.address}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field id={id("notes")} label="Notes for the kitchen" optional error={e.notes}>
        {(d) => (
          <Textarea
            id={id("notes")}
            name="notes"
            rows={2}
            defaultValue={v("notes")}
            aria-invalid={!!e.notes}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Opening secure payment…" : `Accept and pay ${totalLabel}`}
      </Button>
      <p className="text-sm text-muted">
        You pay the full amount on Stripe&apos;s secure page. The kitchen then confirms the booking; if it
        can&apos;t, you get a full refund and the other quotes open again.
      </p>
    </form>
  );
}
