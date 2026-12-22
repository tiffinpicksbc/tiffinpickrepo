"use client";

import { useActionState } from "react";
import { FormMessage, value, values } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select, Textarea } from "@/components/ui/field";
import { shortCityLabel } from "@/lib/constants/cities";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { initialFormState } from "@/server/actions/form-state";
import { createCateringRequest } from "@/server/actions/catering";

type Props = { cities: string[]; minDate: string; maxDate: string; minDays: number };

/** A customer's catering request: what, when, where and for how many. No contact details until they book. */
export function CateringRequestForm({ cities, minDate, maxDate, minDays }: Props) {
  const [state, action, pending] = useActionState(createCateringRequest, initialFormState);
  const e = state.errors ?? {};
  const v = (key: string, fallback = "") => value(state, key) ?? fallback;
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="cr-city" label="City of the event" error={e.city}>
          {(d) => (
            <Select
              id="cr-city"
              name="city"
              required
              defaultValue={v("city")}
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
        <Field id="cr-guests" label="Guests" hint="10 or more." error={e.guests}>
          {(d) => (
            <Input
              id="cr-guests"
              name="guests"
              type="number"
              inputMode="numeric"
              min={10}
              max={1000}
              required
              defaultValue={v("guests")}
              aria-invalid={!!e.guests}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="cr-date" label="Date" hint={`At least ${minDays} days from today.`} error={e.eventOn}>
          {(d) => (
            <Input
              id="cr-date"
              name="eventOn"
              type="date"
              required
              min={minDate}
              max={maxDate}
              defaultValue={v("eventOn")}
              aria-invalid={!!e.eventOn}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="cr-time" label="Food should arrive by" error={e.deliverAt}>
          {(d) => (
            <Input
              id="cr-time"
              name="deliverAt"
              type="time"
              required
              defaultValue={v("deliverAt", "18:00")}
              aria-invalid={!!e.deliverAt}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <ChoiceGroup
        name="diets"
        legend="Diets to cater for"
        type="checkbox"
        optional
        options={PICKABLE_DIETS}
        selected={values(state, "diets")}
        error={e.diets}
      />
      <Field
        id="cr-budget"
        label="Budget for the food (CAD)"
        optional
        hint="Helps kitchens suggest a menu. Not shown to anyone else."
        error={e.budget}
      >
        {(d) => (
          <Input
            id="cr-budget"
            name="budget"
            inputMode="decimal"
            placeholder="800"
            defaultValue={v("budget")}
            aria-invalid={!!e.budget}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id="cr-details"
        label="About the event"
        optional
        hint="The occasion, dishes you'd like, serving style (buffet, boxes), allergies to plan around. No names or addresses yet."
        error={e.details}
      >
        {(d) => (
          <Textarea
            id="cr-details"
            name="details"
            rows={4}
            maxLength={1000}
            defaultValue={v("details")}
            aria-invalid={!!e.details}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Ask kitchens for quotes"}
      </Button>
      <p className="text-sm text-muted">
        Kitchens that cater and deliver to your city see the request without your name or contact details, and
        we email you each quote. Nothing is charged until you accept one.
      </p>
    </form>
  );
}
