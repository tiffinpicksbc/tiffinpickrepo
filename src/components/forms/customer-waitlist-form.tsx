"use client";

import { CREDIT_OFFER_TERMS } from "@/lib/marketplace/credits";
import { TownField } from "@/components/forms/town-field";
import { OUTSIDE_CITY } from "@/lib/geo/towns";
import type { CityOption } from "@/lib/constants/cities";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select } from "@/components/ui/field";
import { CAMPUSES } from "@/lib/constants/campuses";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { CUSTOMER_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import type { WaitlistAccount } from "@/server/waitlist-account";
import { joinCustomerWaitlist } from "@/server/actions/waitlist";
import { CityOptions, FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

/**
 * The second step of sign-up (`/account/welcome`): the signed-in customer's city, diets, emails and a friend's
 * invite code. `defaultCity` pre-selects the city (from a city page). Saving opens the kitchens for that city.
 */
export function CustomerWaitlistForm({
  defaultCity,
  cities,
  account,
  promo,
}: {
  defaultCity?: string;
  cities: readonly CityOption[];
  account?: WaitlistAccount | null;
  /** "Sign up and get $10 off your first plan…", from the credit rules in force. */
  promo?: string | null;
}) {
  const entry = account?.entry ?? null;
  const onList = entry?.city ? cities.find((c) => c.value === entry.city)?.label : (entry?.town ?? undefined);
  const [state, action, pending] = useActionState(joinCustomerWaitlist, initialFormState);

  return (
    // key: re-mount after each attempt so defaultValues reflect what was submitted.
    <form
      key={JSON.stringify(state.values)}
      action={action}
      onSubmit={() => {
        if (!entry) trackEvent("Customer sign up");
      }}
      noValidate
      className="relative space-y-5"
    >
      <FormMessage state={state} />
      <Honeypot />

      {account && (
        <p className="rounded-xl bg-brand-soft p-4">
          {onList ? (
            <>
              You&apos;re signed up for <strong>{onList}</strong>. Change your details below if you like.
            </>
          ) : (
            <>
              Signed in as <strong>{account.email}</strong>.
            </>
          )}
        </p>
      )}

      {promo && !account?.entry && (
        <div>
          <p className="font-semibold text-brand">{promo}</p>
          <p className="mt-1 text-xs text-muted">{CREDIT_OFFER_TERMS}</p>
        </div>
      )}

      <CustomerDetailsFields state={state} entry={entry} defaultCity={defaultCity} cities={cities} />

      <PrivacyNotice>
        We use your city to show you kitchens that deliver there and to bring more kitchens to it, and, if you
        tick the box, to email you. We keep your data in Canada and never sell it.
      </PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Saving…" : onList ? "Save changes" : "See kitchens"}
      </Button>
    </form>
  );
}

/** City, campus, diets, invite code and email consent: the sign-up box and the details page share them. */
export function CustomerDetailsFields({
  state,
  entry = null,
  defaultCity,
  cities,
}: {
  state: FormState;
  entry?: WaitlistAccount["entry"] | null;
  defaultCity?: string;
  cities: readonly CityOption[];
}) {
  const e = state.errors ?? {};
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <TownField
          cities={cities}
          citySelectId="c-city"
          defaultValue={value(state, "town") ?? entry?.town ?? ""}
          error={e.town}
        />
        <Field id="c-city" label="City" error={e.city}>
          {(d) => (
            <Select
              id="c-city"
              name="city"
              defaultValue={
                value(state, "city") ??
                entry?.city ??
                (entry?.town ? OUTSIDE_CITY : undefined) ??
                defaultCity ??
                ""
              }
              aria-invalid={!!e.city}
              aria-describedby={d}
            >
              <CityOptions placeholder="Choose your city" cities={cities} />
              <option value={OUTSIDE_CITY}>Somewhere else (type your town)</option>
            </Select>
          )}
        </Field>
      </div>

      <Field id="c-campus" label="Student? Pick your campus" optional error={e.campus}>
        {(d) => (
          <Select
            id="c-campus"
            name="campus"
            defaultValue={value(state, "campus") ?? entry?.campus ?? ""}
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
        selected={state.values ? values(state, "diets") : (entry?.diets ?? [])}
        error={e.diets}
      />

      {!entry && (
        <details className="group" open={!!e.inviteCode || !!value(state, "inviteCode")}>
          <summary className="cursor-pointer font-semibold text-brand">
            Have an invite code from a friend?
          </summary>
          <div className="mt-3">
            <Field id="c-invite" label="Invite code" optional error={e.inviteCode}>
              {(d) => (
                <Input
                  id="c-invite"
                  name="inviteCode"
                  autoComplete="off"
                  autoCapitalize="characters"
                  maxLength={12}
                  className="w-40 uppercase"
                  defaultValue={value(state, "inviteCode") ?? ""}
                  aria-invalid={!!e.inviteCode}
                  aria-describedby={d}
                />
              )}
            </Field>
          </div>
        </details>
      )}

      {entry?.consentEmail ? (
        <p className="text-muted">We&apos;ll email you when new kitchens start delivering to your city.</p>
      ) : (
        <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
          <input
            type="checkbox"
            name="consentEmail"
            className="mt-1 size-5 shrink-0 accent-[#0e6b4f]"
            defaultChecked={value(state, "consentEmail") === "on"}
          />
          <span>{CUSTOMER_CONSENT_TEXT}</span>
        </label>
      )}
    </>
  );
}
