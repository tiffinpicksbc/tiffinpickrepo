"use client";

import { useMemo, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import type { CityOption } from "@/lib/constants/cities";
import { matchTown, OUTSIDE_CITY, townSuggestions } from "@/lib/geo/towns";

/**
 * "Town or neighbourhood" with suggestions from our place list (founder, 2026-12-29). Picking a place fills the city
 * dropdown with the city it belongs to (Newton → Surrey, Ladner → Delta), or "Somewhere else" for a place outside the
 * cities we serve. Without JavaScript the box still sends the town and the server works the city out the same way.
 */
export function TownField({
  cities,
  citySelectId,
  defaultValue,
  error,
}: {
  cities: readonly CityOption[];
  citySelectId: string;
  defaultValue?: string;
  error?: string;
}) {
  const suggestions = useMemo(() => townSuggestions(cities), [cities]);
  const [note, setNote] = useState("");

  function onTown(typed: string) {
    const match = matchTown(typed, cities);
    const select = document.getElementById(citySelectId) as HTMLSelectElement | null;
    if (!match || !select) {
      setNote("");
      return;
    }
    select.value = match.city ?? OUTSIDE_CITY;
    const city = cities.find((c) => c.value === match.city);
    if (!match.town) setNote("");
    else if (city) setNote(`${match.town} is in ${city.short}.`);
    else
      setNote(
        `${match.town} isn't in a city we serve yet. You can still sign up, and we'll know you're there.`,
      );
  }

  return (
    <Field
      id="c-town"
      label="Town or neighbourhood"
      optional
      hint="Start typing, for example Newton or Ladner, and we'll pick your city."
      error={error}
    >
      {(d) => (
        <>
          <Input
            id="c-town"
            name="town"
            list="c-town-list"
            autoComplete="off"
            maxLength={60}
            defaultValue={defaultValue}
            onChange={(e) => onTown(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={d}
          />
          <datalist id="c-town-list">
            {suggestions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <p aria-live="polite" className="mt-1 text-sm text-brand">
            {note}
          </p>
        </>
      )}
    </Field>
  );
}
