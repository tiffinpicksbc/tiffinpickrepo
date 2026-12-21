"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select } from "@/components/ui/field";
import { CAMPUSES } from "@/lib/constants/campuses";
import { BUDGETS, CUISINES, DIETS } from "@/lib/constants/options";
import { STUDENT_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState } from "@/server/actions/form-state";
import { joinStudentWaitlist } from "@/server/actions/waitlist";
import { FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

export function StudentWaitlistForm() {
  const [state, action, pending] = useActionState(joinStudentWaitlist, initialFormState);
  const done = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.status === "success") {
      done.current?.focus();
      trackEvent("Student waitlist signup");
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
          We&apos;ll use your area to bring kitchens near you onto Tiffin Picks. Thanks for helping us get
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

      <Field id="s-email" label="Email" error={e.email}>
        {(d) => (
          <Input
            id="s-email"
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

      <Field id="s-first-name" label="First name" optional error={e.firstName}>
        {(d) => (
          <Input
            id="s-first-name"
            name="firstName"
            autoComplete="given-name"
            defaultValue={value(state, "firstName")}
            aria-invalid={!!e.firstName}
            aria-describedby={d}
          />
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="s-postal"
          label="Postal code"
          error={e.postalCode}
          hint="The first 3 characters are enough. Needed if you don't pick a campus."
        >
          {(d) => (
            <Input
              id="s-postal"
              name="postalCode"
              autoComplete="postal-code"
              maxLength={7}
              placeholder="V3W"
              className="uppercase"
              defaultValue={value(state, "postalCode")}
              aria-invalid={!!e.postalCode}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="s-campus" label="Nearest campus" error={e.campus} hint="Or choose your campus.">
          {(d) => (
            <Select
              id="s-campus"
              name="campus"
              defaultValue={value(state, "campus") ?? ""}
              aria-invalid={!!e.campus}
              aria-describedby={d}
            >
              <option value="">Choose a campus</option>
              {CAMPUSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <ChoiceGroup
        name="diet"
        legend="Diet"
        type="radio"
        options={DIETS}
        selected={values(state, "diet").length ? values(state, "diet") : ["no_preference"]}
        error={e.diet}
      />

      <ChoiceGroup
        name="cuisines"
        legend="Cuisines you like"
        type="checkbox"
        optional
        options={CUISINES}
        selected={values(state, "cuisines")}
        error={e.cuisines}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="s-budget" label="Monthly food budget" optional error={e.budget}>
          {(d) => (
            <Select
              id="s-budget"
              name="budget"
              defaultValue={value(state, "budget") ?? ""}
              aria-invalid={!!e.budget}
              aria-describedby={d}
            >
              <option value="">Choose a range</option>
              {BUDGETS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="s-start" label="When would you like to start?" optional error={e.startDate}>
          {(d) => (
            <Input
              id="s-start"
              name="startDate"
              type="date"
              defaultValue={value(state, "startDate")}
              aria-invalid={!!e.startDate}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>

      <Field
        id="s-phone"
        label="Phone"
        optional
        error={e.phone}
        hint="Only used if we can't reach you by email."
      >
        {(d) => (
          <Input
            id="s-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            defaultValue={value(state, "phone")}
            aria-invalid={!!e.phone}
            aria-describedby={d}
          />
        )}
      </Field>

      <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
        <input
          type="checkbox"
          name="consentEmail"
          className="mt-1 size-5 shrink-0 accent-ink"
          defaultChecked={value(state, "consentEmail") === "on"}
        />
        <span>{STUDENT_CONSENT_TEXT}</span>
      </label>

      <PrivacyNotice>
        We collect these details to measure demand in your area and, if you tick the box, to email you. We
        store only the first 3 characters of your postal code, keep your data in Canada and never sell it.
      </PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Joining…" : "Join the waitlist"}
      </Button>
    </form>
  );
}
