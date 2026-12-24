"use client";

import { useActionState } from "react";
import { FormMessage, value } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { COMMUNITY_KINDS } from "@/lib/communities/discover";
import { CAMPUSES } from "@/lib/constants/campuses";
import { addCommunity, findCommunities } from "@/server/actions/admin-communities";
import { initialFormState } from "@/server/actions/form-state";

type City = { value: string; short: string };

function Done({ message }: { message?: string }) {
  return message ? (
    <p role="status" className="rounded-xl bg-brand-soft p-4">
      {message}
    </p>
  ) : null;
}

/** Adds a group from a link (free): the admin searched in their own browser and pastes what they found. */
export function AddCommunityForm({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState(addCommunity, initialFormState);
  const e = state.errors ?? {};
  const keep = state.status === "error";
  const v = (key: string, fallback = "") => (keep ? (value(state, key) ?? fallback) : fallback);
  return (
    <form
      action={action}
      noValidate
      className="space-y-4"
      key={state.status === "success" ? state.message : "form"}
    >
      <FormMessage state={state} />
      <Done message={state.status === "success" ? state.message : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="cm-link" label="Link to the group or page" error={e.link}>
          {(d) => (
            <Input
              id="cm-link"
              name="link"
              type="url"
              defaultValue={v("link")}
              aria-invalid={!!e.link}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="cm-name" label="Group name" error={e.name}>
          {(d) => (
            <Input
              id="cm-name"
              name="name"
              maxLength={120}
              defaultValue={v("name")}
              aria-invalid={!!e.name}
              aria-describedby={d}
            />
          )}
        </Field>
        <Field id="cm-kind" label="Kind" error={e.kind}>
          {(d) => (
            <Select id="cm-kind" name="kind" defaultValue={v("kind", "facebook_group")} aria-describedby={d}>
              {COMMUNITY_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="cm-campus" label="Campus" optional error={e.campus}>
          {(d) => (
            <Select id="cm-campus" name="campus" defaultValue={v("campus")} aria-describedby={d}>
              <option value="">None</option>
              {CAMPUSES.filter((c) => c.value !== "other").map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          id="cm-city"
          label="City"
          optional
          hint="Filled from the campus if you leave it."
          error={e.city}
        >
          {(d) => (
            <Select id="cm-city" name="city" defaultValue={v("city")} aria-describedby={d}>
              <option value="">None</option>
              {cities.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.short}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add group"}
      </Button>
    </form>
  );
}

/** "Find more": searches the next few campuses (within the free monthly allowance). */
export function FindCommunities() {
  const [state, action, pending] = useActionState(findCommunities, initialFormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <Done message={state.status === "success" ? state.message : undefined} />
      <Button type="submit" disabled={pending}>
        {pending ? "Searching… (about 10 seconds)" : "Find more groups"}
      </Button>
    </form>
  );
}
