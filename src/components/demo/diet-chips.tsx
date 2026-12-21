"use client";

import Link from "next/link";
import { DietMark } from "./demo-chrome";

/**
 * Diet filters as chips you can combine. They belong to the filter form (via `form`), so without JavaScript
 * they are sent with "Show kitchens"; with JavaScript a tap updates the list straight away.
 */
export function DietChips({
  formId,
  choices,
  selected,
  clearHref,
}: {
  formId: string;
  choices: readonly { value: string; label: string }[];
  selected: readonly string[];
  clearHref: string;
}) {
  return (
    <fieldset className="mt-4 min-w-0">
      <legend className="sr-only">Diet (pick any)</legend>
      <div className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4">
        {selected.length > 0 && (
          <Link
            href={clearHref}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line px-4 text-sm font-semibold hover:border-ink"
          >
            Clear diets
          </Link>
        )}
        {choices.map((d) => (
          <label
            key={d.value}
            className="relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-cream px-4 text-sm font-semibold whitespace-nowrap hover:bg-line has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              type="checkbox"
              name="diet"
              value={d.value}
              form={formId}
              defaultChecked={selected.includes(d.value)}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <DietMark veg={d.value === "veg" || d.value === "jain"} />
            {d.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
