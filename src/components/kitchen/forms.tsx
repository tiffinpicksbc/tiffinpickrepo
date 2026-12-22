"use client";

import type { CityOption } from "@/lib/constants/cities";

import { useActionState } from "react";
import { EmailCodeForm } from "@/components/forms/email-code-form";
import { FormMessage, value } from "@/components/forms/form-parts";
import { CityOptions } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PhoneInput } from "@/components/ui/phone-input";
import { DOCUMENT_KINDS } from "@/lib/validation/kitchen";
import { initialFormState, type FormState } from "@/server/actions/form-state";
import {
  acceptVendorAgreement,
  saveKitchenDetails,
  submitKitchenForReview,
  uploadKitchenDocument,
} from "@/server/actions/kitchen";
import { sendKitchenMagicLink } from "@/server/actions/kitchen-auth";

function Done({ state }: { state: FormState }) {
  return (
    <p role="status" className="min-h-6 text-sm font-semibold text-brand">
      {state.status === "success" ? state.message : ""}
    </p>
  );
}

export function KitchenLoginForm() {
  const [state, action, pending] = useActionState(sendKitchenMagicLink, initialFormState);
  if (state.status === "success" && typeof state.values?.email === "string") {
    return <EmailCodeForm email={state.values.email} next={"/kitchen"} />;
  }
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <Field id="kitchen-email" label="Email" error={state.errors?.email}>
        {(d) => (
          <Input
            id="kitchen-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={!!state.errors?.email}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Email me a sign-in link and code"}
      </Button>
    </form>
  );
}

type Details = { businessName: string; city: string; phone: string; about: string };

export function KitchenDetailsForm({
  current,
  isNew,
  cities,
}: {
  current?: Details;
  isNew: boolean;
  cities: readonly CityOption[];
}) {
  const [state, action, pending] = useActionState(saveKitchenDetails, initialFormState);
  const e = state.errors ?? {};
  const v = (key: keyof Details) => value(state, key) ?? current?.[key] ?? "";
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="kd-name" label="Kitchen name" error={e.businessName}>
          {(d) => (
            <Input
              id="kd-name"
              name="businessName"
              autoComplete="organization"
              required
              defaultValue={v("businessName")}
              aria-invalid={!!e.businessName}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="kd-phone" label="Phone" hint="10 digits, like 604-555-0123." error={e.phone}>
          {(d) => (
            <PhoneInput
              id="kd-phone"
              name="phone"
              required
              defaultValue={v("phone")}
              aria-invalid={!!e.phone}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field id="kd-city" label="Where is your kitchen?" error={e.city}>
        {(d) => (
          <Select
            id="kd-city"
            name="city"
            required
            defaultValue={v("city")}
            aria-invalid={!!e.city}
            aria-describedby={d}
          >
            <CityOptions placeholder="Choose a city" cities={cities} />
          </Select>
        )}
      </Field>
      <Field
        id="kd-about"
        label="About your kitchen"
        optional
        hint="What you cook and what makes it yours. Customers will see this."
        error={e.about}
      >
        {(d) => (
          <Textarea
            id="kd-about"
            name="about"
            maxLength={1000}
            defaultValue={v("about")}
            aria-describedby={d}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : isNew ? "Create my kitchen" : "Save details"}
        </Button>
        <Done state={state} />
      </div>
    </form>
  );
}

export function DocumentUploadForm() {
  const [state, action, pending] = useActionState(uploadKitchenDocument, initialFormState);
  const e = state.errors ?? {};
  return (
    <form
      key={state.status === "success" ? state.message : "upload"}
      action={action}
      noValidate
      className="space-y-5"
    >
      <FormMessage state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="doc-kind" label="Document" error={e.kind}>
          {(d) => (
            <Select
              id="doc-kind"
              name="kind"
              defaultValue={value(state, "kind") ?? "health_permit"}
              aria-describedby={d}
            >
              {DOCUMENT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          id="doc-expires"
          label="Expiry date"
          hint="Required for the health permit."
          error={e.expiresOn}
        >
          {(d) => (
            <Input
              id="doc-expires"
              name="expiresOn"
              type="date"
              defaultValue={value(state, "expiresOn") ?? ""}
              aria-invalid={!!e.expiresOn}
              aria-describedby={d}
            />
          )}
        </Field>
      </div>
      <Field id="doc-file" label="File" hint="A PDF or a clear photo, up to 10 MB." error={e.file}>
        {(d) => (
          <Input
            id="doc-file"
            name="file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            required
            aria-invalid={!!e.file}
            aria-describedby={d}
            className="py-2.5"
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </Button>
        <Done state={state} />
      </div>
    </form>
  );
}

export function AgreementForm() {
  const [state, action, pending] = useActionState(acceptVendorAgreement, initialFormState);
  const error = state.errors?.agree;
  return (
    <form action={action} noValidate className="space-y-4">
      <FormMessage state={state} />
      <label className="flex gap-3 rounded-xl border border-line bg-surface p-4">
        <input
          type="checkbox"
          name="agree"
          className="mt-1 size-5 shrink-0 accent-[#0e6b4f]"
          aria-invalid={!!error}
          aria-describedby={error ? "agree-error" : undefined}
        />
        <span>I have read the agreement above and accept it on behalf of my kitchen.</span>
      </label>
      {error && (
        <p id="agree-error" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Accept agreement"}
      </Button>
    </form>
  );
}

export function SubmitForReviewForm({ ready }: { ready: boolean }) {
  const [state, action, pending] = useActionState(submitKitchenForReview, initialFormState);
  return (
    <form action={action} className="space-y-3">
      {state.status === "error" && (
        <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending || !ready}>
        {pending ? "Sending…" : "Send for review"}
      </Button>
      {!ready && <p className="text-sm text-muted">Finish the steps above first.</p>}
    </form>
  );
}
