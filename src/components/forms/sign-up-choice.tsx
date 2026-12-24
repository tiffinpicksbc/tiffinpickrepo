"use client";

import { useActionState, useState } from "react";
import { CustomerLoginForm } from "@/components/account/login-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { CityOption } from "@/lib/constants/cities";
import { HONEYPOT_FIELD, initialFormState, type FormState } from "@/server/actions/form-state";
import { finishSignUp, startSignUp } from "@/server/actions/waitlist";
import { CustomerDetailsFields } from "./customer-waitlist-form";
import { FormMessage, Honeypot, PrivacyNotice, trackEvent } from "./form-parts";

type Mode = "signup" | "login";

/**
 * Two choices (founder, 2026-12-24): "Already signed up? Log in" asks only the email, then the code. "New here? Sign
 * up" asks the email and the customer's details on one screen, then the code, and saves them. Either way the login is
 * kept (the session cookie lasts 400 days and is refreshed on each visit).
 */
export function SignUpChoice({ city, cities }: { city?: string; cities: readonly CityOption[] }) {
  const [mode, setMode] = useState<Mode>("signup");
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => setMode(m)}
      className="press min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold text-muted aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-5">
      <div role="group" aria-label="Sign up or log in" className="flex gap-1 rounded-xl bg-line/60 p-1">
        {tab("signup", "New here? Sign up")}
        {tab("login", "Already signed up? Log in")}
      </div>
      {mode === "signup" ? (
        <NewCustomer city={city} cities={cities} />
      ) : (
        <div className="space-y-3">
          <p className="text-muted">Enter your email and we&apos;ll send you a code. No password.</p>
          <CustomerLoginForm next="/account/welcome?login=1" mode="login" submitLabel="Email me a code" />
        </div>
      )}
    </div>
  );
}

function NewCustomer({ city, cities }: { city?: string; cities: readonly CityOption[] }) {
  const [state, action, pending] = useActionState(startSignUp, initialFormState);
  if (state.status === "success" && typeof state.values?.email === "string") {
    return <SignUpCode details={state} />;
  }
  const e = state.errors ?? {};
  const typed = state.values?.email;
  return (
    <form
      key={JSON.stringify(state.values)}
      action={action}
      onSubmit={() => trackEvent("Customer sign up")}
      noValidate
      className="space-y-5"
    >
      <FormMessage state={state} />
      <Honeypot />
      <Field id="signup-email" label="Email" error={e.email}>
        {(d) => (
          <Input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={typeof typed === "string" ? typed : ""}
            aria-invalid={!!e.email}
            aria-describedby={d}
          />
        )}
      </Field>
      <CustomerDetailsFields state={state} defaultCity={city} cities={cities} />
      <PrivacyNotice>
        We use your city to show you kitchens that deliver there and to bring more kitchens to it, and, if you
        tick the box, to email you. We keep your data in Canada and never sell it.
      </PrivacyNotice>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Sign up"}
      </Button>
    </form>
  );
}

/** Step two of a new sign-up: the code. The details ride along as hidden fields and are saved once it's right. */
function SignUpCode({ details }: { details: FormState }) {
  const [state, action, pending] = useActionState(finishSignUp, initialFormState);
  const values = state.values ?? details.values ?? {};
  // The details only: a code typed earlier must never ride along (the server would read it instead of the new one).
  const detailFields = Object.entries(values).filter(([name]) => name !== "code" && name !== HONEYPOT_FIELD);
  const hidden = detailFields.flatMap(([name, v]) =>
    (Array.isArray(v) ? v : [v]).map((one, i) => (
      <input key={`${name}-${i}`} type="hidden" name={name} value={String(one)} />
    )),
  );
  return (
    <div className="space-y-4">
      <p role="status" className="rounded-xl bg-brand-soft p-4">
        Check your inbox. We&apos;ve emailed <strong>{String(values.email)}</strong> a code. Type it here to
        finish signing up.
      </p>
      <form action={action} noValidate className="space-y-4">
        <FormMessage state={state} />
        {hidden}
        <Field id="signup-code" label="Code from the email" error={state.errors?.code}>
          {(d) => (
            <Input
              id="signup-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              required
              className="w-40 text-lg tracking-widest"
              aria-invalid={!!state.errors?.code}
              aria-describedby={d}
            />
          )}
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Signing up…" : "Finish signing up"}
        </Button>
      </form>
    </div>
  );
}
