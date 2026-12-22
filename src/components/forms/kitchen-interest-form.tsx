"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select } from "@/components/ui/field";
import type { CityOption } from "@/lib/constants/cities";
import { HEALTH_AUTHORITIES, type HealthAuthorityId } from "@/lib/constants/health-authorities";
import { PhoneInput } from "@/components/ui/phone-input";
import { PERMIT_STATUSES } from "@/lib/constants/options";
import { KITCHEN_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState } from "@/server/actions/form-state";
import { submitKitchenInterest } from "@/server/actions/waitlist";
import { CityOptions, FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

/** A city with the health authority that issues food permits there. */
export type PermitCity = CityOption & { healthAuthority: HealthAuthorityId };

export function KitchenInterestForm({ cities }: { cities: readonly PermitCity[] }) {
  const cityChoices = cities.map((c) => ({ value: c.value, label: c.short }));
  const [state, action, pending] = useActionState(submitKitchenInterest, initialFormState);
  const done = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};
  const areas = values(state, "deliveryAreas");
  const [city, setCity] = useState(value(state, "city") ?? "");
  const permitCity = cities.find((c) => c.value === city);
  const authority = permitCity ? HEALTH_AUTHORITIES[permitCity.healthAuthority] : undefined;

  useEffect(() => {
    if (state.status === "success") {
      done.current?.focus();
      trackEvent("Kitchen interest");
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
          We&apos;ll call or email you about joining Tiffin Picks and how many people near you want tiffin.
        </p>
      </div>
    );
  }

  return (
    <form key={JSON.stringify(state.values)} action={action} noValidate className="relative space-y-5">
      <FormMessage state={state} />
      <Honeypot />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="k-name" label="Your name" error={e.contactName}>
          {(d) => (
            <Input
              id="k-name"
              name="contactName"
              autoComplete="name"
              required
              defaultValue={value(state, "contactName")}
              aria-invalid={!!e.contactName}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="k-business" label="Kitchen name" optional error={e.businessName}>
          {(d) => (
            <Input
              id="k-business"
              name="businessName"
              autoComplete="organization"
              defaultValue={value(state, "businessName")}
              aria-invalid={!!e.businessName}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="k-phone" label="Phone" hint="10 digits, like 604-555-0123." error={e.phone}>
          {(d) => (
            <PhoneInput
              id="k-phone"
              name="phone"
              required
              defaultValue={value(state, "phone")}
              aria-invalid={!!e.phone}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="k-email" label="Email" error={e.email}>
          {(d) => (
            <Input
              id="k-email"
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
      </div>

      <Field id="k-city" label="Where is your kitchen?" error={e.city}>
        {(d) => (
          <Select
            id="k-city"
            name="city"
            required
            defaultValue={value(state, "city") ?? ""}
            onChange={(event) => setCity(event.target.value)}
            aria-invalid={!!e.city}
            aria-describedby={[d, "k-city-authority"].filter(Boolean).join(" ")}
          >
            <CityOptions placeholder="Choose a city" cities={cities} />
          </Select>
        )}
      </Field>
      <p id="k-city-authority" aria-live="polite" className="-mt-3 text-sm text-muted empty:hidden">
        {authority && (
          <>
            Food permits for {permitCity?.short} come from {authority.name}.{" "}
            <a href={authority.permitsUrl} rel="noopener" className="font-semibold text-brand underline">
              How to get one
            </a>
          </>
        )}
      </p>

      <details open={areas.length > 0} className="rounded-xl border border-line bg-surface p-4">
        <summary className="cursor-pointer font-semibold">
          Deliver to other cities too? <span className="font-normal text-muted">(optional)</span>
        </summary>
        <div className="mt-4">
          <ChoiceGroup
            name="deliveryAreas"
            legend="Other cities you deliver to"
            type="checkbox"
            options={cityChoices}
            selected={areas}
            error={e.deliveryAreas}
          />
        </div>
      </details>

      <ChoiceGroup
        name="permitStatus"
        legend="Do you have a food permit?"
        type="radio"
        options={PERMIT_STATUSES}
        selected={values(state, "permitStatus")}
        error={e.permitStatus}
      />

      <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
        <input
          type="checkbox"
          name="consentEmail"
          className="mt-1 size-5 shrink-0 accent-[#0e6b4f]"
          defaultChecked={value(state, "consentEmail") === "on"}
        />
        <span>{KITCHEN_CONSENT_TEXT}</span>
      </label>

      <PrivacyNotice>We use these details to contact you about joining Tiffin Picks.</PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Register my kitchen"}
      </Button>
    </form>
  );
}
