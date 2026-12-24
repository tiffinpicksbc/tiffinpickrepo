"use client";

import Link from "next/link";
import { DietMark } from "./demo-chrome";

/**
 * Filters as chips you can combine. They belong to the filter form (via `form`), so without JavaScript
 * they are sent with "Show kitchens"; with JavaScript a tap updates the list straight away.
 */
export function FilterChips({
  formId,
  name,
  legend,
  choices,
  selected,
  clearHref,
  clearLabel,
  kind,
}: {
  formId: string;
  name: string;
  /** Shown before the chips. */
  legend: string;
  choices: readonly { value: string; label: string }[];
  selected: readonly string[];
  clearHref: string;
  clearLabel: string;
  kind: "diet" | "avoid" | "style";
}) {
  return (
    <fieldset className="mt-3 min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="scroll-row -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        <span aria-hidden="true" className="shrink-0 pr-1 text-xs font-semibold text-muted">
          {legend}
        </span>
        {selected.length > 0 && (
          <Link
            href={clearHref}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line px-4 text-sm font-semibold hover:border-ink"
          >
            {clearLabel}
          </Link>
        )}
        {choices.map((c) => (
          <label
            key={c.value}
            className={
              "relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-cream px-4 text-sm font-semibold whitespace-nowrap hover:bg-line has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand " +
              (kind === "avoid"
                ? "has-checked:bg-[#fde8e4] has-checked:text-[#8f1d0e] has-checked:line-through"
                : "has-checked:bg-ink has-checked:text-white")
            }
          >
            <input
              type="checkbox"
              name={name}
              value={c.value}
              form={formId}
              defaultChecked={selected.includes(c.value)}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {kind === "diet" && <DietMark veg={c.value === "veg" || c.value === "jain"} />}
            {c.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
