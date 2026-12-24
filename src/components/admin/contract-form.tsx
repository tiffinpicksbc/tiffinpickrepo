"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { saveContract } from "@/server/actions/kitchen-contracts";
import { initialFormState } from "@/server/actions/form-state";

type Props = { vendorId: string; id?: string; title: string; body: string };

/** The kitchen's contract text, editable until it is sent. */
export function ContractForm({ vendorId, id, title, body }: Props) {
  const [state, action, pending] = useActionState(saveContract, initialFormState);
  const e = state.errors ?? {};
  const keep = state.status === "error";
  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold">
          {state.message}
        </p>
      )}
      <input type="hidden" name="vendorId" value={vendorId} />
      <input type="hidden" name="id" value={id ?? ""} />
      <Field id="contract-title" label="Title" error={e.title}>
        {(d) => (
          <Input
            id="contract-title"
            name="title"
            maxLength={120}
            defaultValue={keep ? (value(state, "title") ?? "") : title}
            aria-invalid={!!e.title}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id="contract-body"
        label="Contract"
        hint='Edit anything. A blank line starts a new section; a section is a heading line, then points starting with "- ".'
        error={e.body}
      >
        {(d) => (
          <Textarea
            id="contract-body"
            name="body"
            rows={24}
            maxLength={40000}
            defaultValue={keep ? (value(state, "body") ?? "") : body}
            aria-invalid={!!e.body}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : id ? "Save draft" : "Start this contract"}
      </Button>
    </form>
  );
}
