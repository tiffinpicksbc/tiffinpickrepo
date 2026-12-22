"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { REGIONS } from "@/lib/constants/cities";
import { HEALTH_AUTHORITIES } from "@/lib/constants/health-authorities";
import { addServiceCity } from "@/server/actions/admin-cities";
import { initialFormState } from "@/server/actions/form-state";

/** Name, region and permit authority for a new service city. */
export function AddCityForm() {
  const [state, action, pending] = useActionState(addServiceCity, initialFormState);
  const e = state.errors ?? {};
  const keep = state.status === "error";
  return (
    <form
      action={action}
      noValidate
      className="space-y-4"
      key={state.status === "success" ? state.message : "form"}
    >
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="city-label" label="City name" hint="As people say it, e.g. Squamish." error={e.label}>
          {(d) => (
            <Input
              id="city-label"
              name="label"
              maxLength={60}
              required
              defaultValue={keep ? (value(state, "label") ?? "") : ""}
              aria-invalid={!!e.label}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="city-region" label="Region" error={e.region}>
          {(d) => (
            <Select
              id="city-region"
              name="region"
              required
              defaultValue={keep ? (value(state, "region") ?? "") : ""}
              aria-invalid={!!e.region}
              aria-describedby={d}
            >
              <option value="">Choose</option>
              {REGIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          id="city-authority"
          label="Food permits from"
          hint="Kitchens there are shown this authority's permit guide."
          error={e.healthAuthority}
        >
          {(d) => (
            <Select
              id="city-authority"
              name="healthAuthority"
              required
              defaultValue={keep ? (value(state, "healthAuthority") ?? "") : ""}
              aria-invalid={!!e.healthAuthority}
              aria-describedby={d}
            >
              <option value="">Choose</option>
              {Object.entries(HEALTH_AUTHORITIES).map(([id, a]) => (
                <option key={id} value={id}>
                  {a.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add city"}
      </Button>
      <p role="status" className="min-h-6 text-sm font-semibold text-brand">
        {state.status === "success" ? state.message : ""}
      </p>
    </form>
  );
}
