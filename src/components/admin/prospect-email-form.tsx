"use client";

import { useActionState, useState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { sendProspectEmail } from "@/server/actions/admin-prospects";
import { initialFormState } from "@/server/actions/form-state";

type Props = {
  id: string;
  to: string;
  /** Where the address came from, when it isn't the saved one. */
  toNote?: string;
  subject: string;
  message: string;
  footer: string;
  ready: boolean;
};

/** The invitation, editable, with the fixed footer shown underneath. Sent from hello@tiffinpicks.ca. */
export function ProspectEmailForm({ id, to, toNote, subject, message, footer, ready }: Props) {
  const [state, action, pending] = useActionState(sendProspectEmail, initialFormState);
  // One key per page load, so a double press sends once. Open the page again to send another email.
  const [key] = useState(() => crypto.randomUUID());
  const e = state.errors ?? {};
  const keep = state.status === "error";
  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold">
        {state.message}
      </p>
    );
  }
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="key" value={key} />
      <Field id="email-to" label="To" hint={toNote} error={e.to}>
        {(d) => (
          <Input
            id="email-to"
            name="to"
            type="email"
            maxLength={200}
            defaultValue={keep ? (value(state, "to") ?? "") : to}
            aria-invalid={!!e.to}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field id="email-subject" label="Subject" error={e.subject}>
        {(d) => (
          <Input
            id="email-subject"
            name="subject"
            maxLength={150}
            defaultValue={keep ? (value(state, "subject") ?? "") : subject}
            aria-invalid={!!e.subject}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field id="email-message" label="Message" hint="Edit anything you like." error={e.message}>
        {(d) => (
          <Textarea
            id="email-message"
            name="message"
            rows={18}
            maxLength={5000}
            defaultValue={keep ? (value(state, "message") ?? "") : message}
            aria-invalid={!!e.message}
            aria-describedby={d}
          />
        )}
      </Field>
      <div>
        <p className="font-semibold">Added at the end of every email</p>
        <pre className="mt-1.5 rounded-xl border border-line p-4 font-sans text-sm whitespace-pre-wrap text-muted">
          {footer}
        </pre>
      </div>
      <Button type="submit" disabled={pending || !ready}>
        {pending ? "Sending…" : "Send from hello@tiffinpicks.ca"}
      </Button>
    </form>
  );
}
