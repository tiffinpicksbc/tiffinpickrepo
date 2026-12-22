"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { initialFormState } from "@/server/actions/form-state";
import { sendCateringQuote } from "@/server/actions/catering";

type Props = {
  requestId: string;
  maxValidUntil: string;
  minValidUntil: string;
  current?: { food: string; deliveryFee: string; menu: string; validUntil: string };
};

/** The kitchen's quote: food price, delivery fee, menu, and how long the customer has to accept. */
export function CateringQuoteForm({ requestId, maxValidUntil, minValidUntil, current }: Props) {
  const [state, action, pending] = useActionState(sendCateringQuote, initialFormState);
  const e = state.errors ?? {};
  const v = (key: string, fallback = "") => value(state, key) ?? fallback;
  const id = (name: string) => `${name}-${requestId}`;
  return (
    <form action={action} noValidate className="mt-3 space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="requestId" value={requestId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={id("food")} label="Food (CAD)" hint="For everything on the menu." error={e.food}>
          {(d) => (
            <Input
              id={id("food")}
              name="food"
              inputMode="decimal"
              required
              defaultValue={v("food", current?.food)}
              aria-invalid={!!e.food}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id={id("fee")} label="Delivery (CAD)" optional error={e.deliveryFee}>
          {(d) => (
            <Input
              id={id("fee")}
              name="deliveryFee"
              inputMode="decimal"
              placeholder="0"
              defaultValue={v("deliveryFee", current?.deliveryFee)}
              aria-invalid={!!e.deliveryFee}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id={id("valid")} label="Valid until" error={e.validUntil}>
          {(d) => (
            <Input
              id={id("valid")}
              name="validUntil"
              type="date"
              required
              min={minValidUntil}
              max={maxValidUntil}
              defaultValue={v("validUntil", current?.validUntil ?? maxValidUntil)}
              aria-invalid={!!e.validUntil}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field
        id={id("menu")}
        label="Menu"
        hint="Dishes and quantities, serving style, what's included (plates, warmers, setup)."
        error={e.menu}
      >
        {(d) => (
          <Textarea
            id={id("menu")}
            name="menu"
            rows={4}
            maxLength={1000}
            required
            defaultValue={v("menu", current?.menu)}
            aria-invalid={!!e.menu}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : current ? "Send new quote" : "Send quote"}
      </Button>
    </form>
  );
}
