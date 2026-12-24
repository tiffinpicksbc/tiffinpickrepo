"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { saveGstSettings, type GstFormState } from "@/server/actions/kitchen-gst";

/** The kitchen's GST number and its "Charge GST" switch. */
export function GstForm({
  gstNumber,
  chargesGst,
  rate,
}: {
  gstNumber: string;
  chargesGst: boolean;
  rate: string;
}) {
  const [state, action, pending] = useActionState<GstFormState, FormData>(saveGstSettings, {
    status: "idle",
  });
  const error = state.status === "error" ? state.message : undefined;
  return (
    <form action={action} noValidate className="space-y-4">
      {state.status === "saved" && (
        <p role="status" className="rounded-xl bg-brand-soft p-3 text-sm">
          {state.message}
        </p>
      )}
      <Field
        id="gst-number"
        label="GST number"
        optional
        hint="Your 9-digit business number, RT and 4 digits, like 123456789RT0001."
        error={error}
      >
        {(d) => (
          <Input
            id="gst-number"
            name="gstNumber"
            autoComplete="off"
            spellCheck={false}
            maxLength={24}
            defaultValue={state.gstNumber ?? gstNumber}
            aria-invalid={!!error}
            aria-describedby={d}
          />
        )}
      </Field>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="chargesGst"
          defaultChecked={state.chargesGst ?? chargesGst}
          className="mt-1 size-5 accent-[var(--color-brand)]"
        />
        <span>
          <span className="block font-semibold">Charge GST on my orders</span>
          <span className="block text-sm text-muted">
            Customers pay {rate} GST on top of your food and delivery prices.
          </span>
        </span>
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
