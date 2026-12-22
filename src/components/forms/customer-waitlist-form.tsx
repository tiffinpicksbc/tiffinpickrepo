"use client";

import type { CityOption } from "@/lib/constants/cities";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select } from "@/components/ui/field";
import { CAMPUSES } from "@/lib/constants/campuses";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { CUSTOMER_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState } from "@/server/actions/form-state";
import { joinCustomerWaitlist } from "@/server/actions/waitlist";
import { CityOptions, FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

/** `defaultCity` pre-selects the city, for example on a city page. */
export function CustomerWaitlistForm({
  defaultCity,
  cities,
}: {
  defaultCity?: string;
  cities: readonly CityOption[];
}) {
  const [state, action, pending] = useActionState(joinCustomerWaitlist, initialFormState);
  const done = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.status === "success") {
      done.current?.focus();
      trackEvent("Customer waitlist signup");
    }
  }, [state]);

  if (state.status === "success") {
    return (
      <div
        ref={done}
        tabIndex={-1}
        role="status"
        className="rounded-2xl bg-surface p-6 text-center shadow-sm"
      >
        <p className="text-2xl font-bold">You&apos;re on the list!</p>
        <p className="mt-2 text-muted">
          We&apos;ll bring kitchens to the cities with the most interest first. Thanks for helping us get
          started.
        </p>
      </div>
    );
  }

  return (
    // key: re-mount after each attempt so defaultValues reflect what was submitted.
    <form key={JSON.stringify(state.values)} action={action} noValidate className="relative space-y-5">
      <FormMessage state={state} />
      <Honeypot />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="c-email" label="Email" error={e.email}>
          {(d) => (
            <Input
              id="c-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={value(state, "email")}
              aria-invalid={!!e.email}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="c-city" label="City" error={e.city}>
          {(d) => (
            <Select
              id="c-city"
              name="city"
              required
              defaultValue={value(state, "city") ?? defaultCity ?? ""}
              aria-invalid={!!e.city}
              aria-describedby={d}
            >
              <CityOptions placeholder="Choose your city" cities={cities} />
            </Select>
          )}
        </Field>
      </div>

      <Field id="c-campus" label="Student? Pick your campus" optional error={e.campus}>
        {(d) => (
          <Select
            id="c-campus"
            name="campus"
            defaultValue={value(state, "campus") ?? ""}
            aria-invalid={!!e.campus}
            aria-describedby={d}
          >
            <option value="">Not a student</option>
            {CAMPUSES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <ChoiceGroup
        name="diets"
        legend="Diet (pick all that apply)"
        type="checkbox"
        optional
        options={PICKABLE_DIETS}
        selected={values(state, "diets")}
        error={e.diets}
      />

      <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
        <input
          type="checkbox"
          name="consentEmail"
          className="mt-1 size-5 shrink-0 accent-[#0e6b4f]"
          defaultChecked={value(state, "consentEmail") === "on"}
        />
        <span>{CUSTOMER_CONSENT_TEXT}</span>
      </label>

      <PrivacyNotice>
        We use your city to decide where to launch first and, if you tick the box, to email you. We keep your
        data in Canada and never sell it.
      </PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Joining…" : "Join the waitlist"}
      </Button>
    </form>
  );
}
