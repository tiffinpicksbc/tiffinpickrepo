"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select, Textarea } from "@/components/ui/field";
import { CUISINES, PERMIT_AUTHORITIES, PERMIT_STATUSES } from "@/lib/constants/options";
import { VENDOR_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState } from "@/server/actions/form-state";
import { submitVendorInterest } from "@/server/actions/waitlist";
import { FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

export function VendorInterestForm() {
  const [state, action, pending] = useActionState(submitVendorInterest, initialFormState);
  const done = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.status === "success") {
      done.current?.focus();
      trackEvent("Vendor interest");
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
        <p className="text-2xl font-bold">Thanks, we&apos;ll be in touch.</p>
        <p className="mt-2 text-muted">
          We&apos;ll contact you about joining Tiffin Picks and the student demand in your delivery areas.
        </p>
      </div>
    );
  }

  return (
    <form key={JSON.stringify(state.values)} action={action} noValidate className="relative space-y-5">
      <FormMessage state={state} />
      <Honeypot />

      <Field id="v-business" label="Business name" error={e.businessName}>
        {(d) => (
          <Input
            id="v-business"
            name="businessName"
            autoComplete="organization"
            required
            defaultValue={value(state, "businessName")}
            aria-invalid={!!e.businessName}
            aria-describedby={d}
          />
        )}
      </Field>

      <Field id="v-contact" label="Contact name" error={e.contactName}>
        {(d) => (
          <Input
            id="v-contact"
            name="contactName"
            autoComplete="name"
            required
            defaultValue={value(state, "contactName")}
            aria-invalid={!!e.contactName}
            aria-describedby={d}
          />
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="v-email" label="Email" error={e.email}>
          {(d) => (
            <Input
              id="v-email"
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
        <Field id="v-phone" label="Phone" error={e.phone}>
          {(d) => (
            <Input
              id="v-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              defaultValue={value(state, "phone")}
              aria-invalid={!!e.phone}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>

      <ChoiceGroup
        name="cuisines"
        legend="Cuisines you cook"
        type="checkbox"
        options={CUISINES}
        selected={values(state, "cuisines")}
        error={e.cuisines}
      />

      <Field
        id="v-areas"
        label="Areas you deliver to"
        error={e.deliveryAreas}
        hint="Cities or postal code prefixes, separated by commas. For example: Surrey, V3W, V3S."
      >
        {(d) => (
          <Textarea
            id="v-areas"
            name="deliveryAreas"
            required
            defaultValue={value(state, "deliveryAreas")}
            aria-invalid={!!e.deliveryAreas}
            aria-describedby={d}
          />
        )}
      </Field>

      <ChoiceGroup
        name="permitStatus"
        legend="Do you hold a food permit?"
        type="radio"
        options={PERMIT_STATUSES}
        selected={values(state, "permitStatus")}
        error={e.permitStatus}
      />

      <Field
        id="v-authority"
        label="Which health authority?"
        error={e.permitAuthority}
        hint="Needed if you hold a permit or have applied."
      >
        {(d) => (
          <Select
            id="v-authority"
            name="permitAuthority"
            defaultValue={value(state, "permitAuthority") ?? ""}
            aria-invalid={!!e.permitAuthority}
            aria-describedby={d}
          >
            <option value="">Choose an authority</option>
            {PERMIT_AUTHORITIES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <ChoiceGroup
        name="alreadyDelivers"
        legend="Do you deliver to customers today?"
        type="radio"
        options={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
        selected={values(state, "alreadyDelivers")}
        error={e.alreadyDelivers}
      />

      <Field
        id="v-capacity"
        label="About how many meals can you make a day?"
        optional
        error={e.dailyCapacity}
      >
        {(d) => (
          <Input
            id="v-capacity"
            name="dailyCapacity"
            type="number"
            inputMode="numeric"
            min={1}
            max={5000}
            defaultValue={value(state, "dailyCapacity")}
            aria-invalid={!!e.dailyCapacity}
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
        <span>{VENDOR_CONSENT_TEXT}</span>
      </label>

      <PrivacyNotice>
        We use these details to contact you about joining Tiffin Picks and to match you with student demand.
        Your permit answer is self-reported: we check documents before any vendor goes live.
      </PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Register interest"}
      </Button>
    </form>
  );
}
