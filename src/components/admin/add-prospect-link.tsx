"use client";

import { useActionState, useState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { browserSearchLinks } from "@/lib/prospects/discover";
import { addProspectFromLink } from "@/server/actions/admin-prospects";
import { initialFormState } from "@/server/actions/form-state";

type City = { value: string; short: string };

/** Free way to add prospects: search in your own browser, paste a business link, we read the page. */
export function AddProspectLink({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState(addProspectFromLink, initialFormState);
  const keep = state.status === "error";
  const [city, setCity] = useState(keep ? (value(state, "city") ?? "") : "");
  const e = state.errors ?? {};
  const label = cities.find((c) => c.value === city)?.short;
  return (
    <form
      action={action}
      noValidate
      className="space-y-4"
      key={state.status === "success" ? state.message : "form"}
    >
      <FormMessage state={state} />
      {state.status === "success" && (
        <p role="status" className="rounded-xl bg-brand-soft p-4">
          {state.message}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="link-city" label="City" error={e.city}>
          {(d) => (
            <Select
              id="link-city"
              name="city"
              value={city}
              onChange={(ev) => setCity(ev.target.value)}
              aria-invalid={!!e.city}
              aria-describedby={d}
            >
              <option value="">Choose</option>
              {cities.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.short}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="link-kind" label="Kind">
          {() => (
            <Select
              id="link-kind"
              name="kind"
              defaultValue={keep ? (value(state, "kind") ?? "") : "tiffin_service"}
            >
              <option value="tiffin_service">Tiffin service</option>
              <option value="restaurant">Restaurant with tiffin plans</option>
            </Select>
          )}
        </Field>
      </div>
      {label && (
        <p className="text-sm">
          Search for {label} in a new tab:{" "}
          {browserSearchLinks(label).map((s, i) => (
            <span key={s.href}>
              {i > 0 && " or "}
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="underline">
                {s.query}
              </a>
            </span>
          ))}
          . Copy the link of any tiffin business you find.
        </p>
      )}
      <Field
        id="link-url"
        label="Link to the business"
        hint="Its website, Instagram or Facebook page."
        error={e.link}
      >
        {(d) => (
          <Input
            id="link-url"
            name="link"
            type="url"
            maxLength={500}
            defaultValue={keep ? (value(state, "link") ?? "") : ""}
            aria-invalid={!!e.link}
            aria-describedby={d}
          />
        )}
      </Field>
      <Field
        id="link-name"
        label="Business name"
        optional
        hint="We read it from their website if you leave it blank."
        error={e.name}
      >
        {(d) => (
          <Input
            id="link-name"
            name="name"
            maxLength={120}
            defaultValue={keep ? (value(state, "name") ?? "") : ""}
            aria-invalid={!!e.name}
            aria-describedby={d}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Reading their page…" : "Add"}
      </Button>
    </form>
  );
}
