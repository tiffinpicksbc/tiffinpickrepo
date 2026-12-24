"use client";

import { CREDIT_OFFER_TERMS } from "@/lib/marketplace/credits";
import type { CityOption } from "@/lib/constants/cities";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup, Field, Input, Select } from "@/components/ui/field";
import { CAMPUSES } from "@/lib/constants/campuses";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { CUSTOMER_CONSENT_TEXT } from "@/lib/validation/consent";
import { initialFormState } from "@/server/actions/form-state";
import type { WaitlistAccount } from "@/server/waitlist-account";
import { joinCustomerWaitlist } from "@/server/actions/waitlist";
import { CityOptions, FormMessage, Honeypot, PrivacyNotice, trackEvent, value, values } from "./form-parts";

/** `defaultCity` pre-selects the city, for example on a city page. */
/**
 * `account`: the signed-in customer (founder: no typing the email again). The form then uses their account email,
 * shows their place on the list if they have one, and saves changes to it.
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
  /** "Join the waitlist and get $10 off your first plan…", from the credit rules in force. */
  promo?: string | null;
}) {
  const entry = account?.entry ?? null;
  const onList = entry?.city ? cities.find((c) => c.value === entry.city)?.label : undefined;
  const [state, action, pending] = useActionState(joinCustomerWaitlist, initialFormState);
  const done = useRef<HTMLDivElement>(null);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.status === "success") {
      done.current?.focus();
      if (state.message !== "updated") trackEvent("Customer waitlist signup");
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
        <p className="text-2xl font-bold">{state.message === "updated" ? "Saved." : "You're on the list!"}</p>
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

      {account && (
        <p className="rounded-xl bg-brand-soft p-4">
          {onList ? (
            <>
              You&apos;re on the waitlist for <strong>{onList}</strong>. Change your details below if you
              like.
            </>
          ) : (
            <>
              Signed in as <strong>{account.email}</strong>. Pick your city and you&apos;re on the list.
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

      <div className="grid gap-5 sm:grid-cols-2">
        {!account && (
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
        )}
        <Field id="c-city" label="City" error={e.city}>
          {(d) => (
            <Select
              id="c-city"
              name="city"
              required
              defaultValue={value(state, "city") ?? entry?.city ?? defaultCity ?? ""}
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
        <p className="text-muted">We&apos;ll email you when we launch in your city.</p>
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

      <PrivacyNotice>
        We use your city to decide where to launch first and, if you tick the box, to email you. We keep your
        data in Canada and never sell it.
      </PrivacyNotice>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Saving…" : onList ? "Save changes" : "Join the waitlist"}
      </Button>
    </form>
  );
}
