"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PhoneInput } from "@/components/ui/phone-input";
import { shortCityLabel } from "@/lib/constants/cities";
import { initialFormState } from "@/server/actions/form-state";
import { placeOrder } from "@/server/actions/checkout";

type Props = {
  planId: string;
  cities: string[];
  defaults: { name: string; city: string; startsOn: string };
  minDate: string;
  maxDate: string;
  totalLabel: string;
};

export function OrderForm({ planId, cities, defaults, minDate, maxDate, totalLabel }: Props) {
  const [state, action, pending] = useActionState(placeOrder, initialFormState);
  const e = state.errors ?? {};
  const v = (key: string, fallback = "") => value(state, key) ?? fallback;
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="planId" value={planId} />
      <Field id="order-name" label="Name for the delivery" error={e.name}>
        {(d) => (
          <Input
            id="order-name"
            name="name"
            autoComplete="name"
            required
            defaultValue={v("name", defaults.name)}
            aria-invalid={!!e.name}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id="order-phone"
        label="Phone"
        hint="The kitchen calls this number if it can't find you."
        error={e.phone}
      >
        {(d) => (
          <PhoneInput
            id="order-phone"
            name="phone"
            required
            defaultValue={v("phone")}
            aria-invalid={!!e.phone}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="order-city" label="City" error={e.city}>
          {(d) => (
            <Select
              id="order-city"
              name="city"
              required
              defaultValue={v("city", defaults.city)}
              aria-invalid={!!e.city}
              aria-describedby={d}
            >
              <option value="">Choose…</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {shortCityLabel(c)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          id="order-start"
          label="Start on or after"
          hint="Meals start on the kitchen's first delivery day from this date."
          error={e.startsOn}
        >
          {(d) => (
            <Input
              id="order-start"
              name="startsOn"
              type="date"
              required
              min={minDate}
              max={maxDate}
              defaultValue={v("startsOn", defaults.startsOn)}
              aria-invalid={!!e.startsOn}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field id="order-address" label="Delivery address" hint="Street, unit and buzzer." error={e.address}>
        {(d) => (
          <Input
            id="order-address"
            name="address"
            autoComplete="street-address"
            required
            defaultValue={v("address")}
            aria-invalid={!!e.address}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field id="order-notes" label="Notes for the kitchen" optional error={e.notes}>
        {(d) => (
          <Textarea
            id="order-notes"
            name="notes"
            rows={2}
            defaultValue={v("notes")}
            aria-invalid={!!e.notes}
            aria-describedby={d}
          />
        )}
      </Field>
      <fieldset className="space-y-4 rounded-2xl border border-line p-4">
        <legend className="px-1 font-semibold">Sending it as a gift?</legend>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="gift" defaultChecked={v("gift") === "on"} className="mt-1 size-4" />
          <span>
            This is a gift. <span className="text-muted">Put their name, number and address above.</span>
          </span>
        </label>
        <Field
          id="order-gift-from"
          label="From"
          hint="Your name, as the recipient knows you."
          error={e.giftFrom}
        >
          {(d) => (
            <Input
              id="order-gift-from"
              name="giftFrom"
              autoComplete="name"
              defaultValue={v("giftFrom")}
              aria-invalid={!!e.giftFrom}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field
          id="order-gift-email"
          label="Their email"
          optional
          hint="We'll tell them a gift is on the way once you've paid."
          error={e.giftEmail}
        >
          {(d) => (
            <Input
              id="order-gift-email"
              name="giftEmail"
              type="email"
              defaultValue={v("giftEmail")}
              aria-invalid={!!e.giftEmail}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="order-gift-message" label="Message" optional error={e.giftMessage}>
          {(d) => (
            <Textarea
              id="order-gift-message"
              name="giftMessage"
              rows={2}
              defaultValue={v("giftMessage")}
              aria-invalid={!!e.giftMessage}
              aria-describedby={d}
            />
          )}
        </Field>
      </fieldset>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Opening secure payment…" : `Continue to payment · ${totalLabel}`}
      </Button>
      <p className="text-sm text-muted">
        You pay on Stripe&apos;s secure page. The kitchen confirms your order; if it can&apos;t, you get a
        full refund.
      </p>
    </form>
  );
}
