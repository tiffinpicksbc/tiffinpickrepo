import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const control =
  "block w-full min-h-12 rounded-xl border border-[#d4d2ce] bg-surface px-4 text-base text-ink placeholder:text-muted/80 hover:border-muted aria-invalid:border-danger";

type FieldProps = {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: (describedBy: string | undefined) => ReactNode;
};

/** Label, hint and error wiring shared by every input. */
export function Field({ id, label, error, hint, optional, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {children(describedBy)}
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

/**
 * React resets a form after its action runs, and a <select> resets to the default it was first rendered with.
 * Keying it on defaultValue rebuilds it when the default changes (for example, to the values just submitted
 * when the server sends the form back with an error), so the choice is not lost.
 */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      key={props.defaultValue === undefined ? undefined : String(props.defaultValue)}
      className={cn(control, "appearance-auto", className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 py-3", className)} {...props} />;
}

type Option = { readonly value: string; readonly label: string };

/** A group of checkboxes or radios in a fieldset with a legend. */
export function ChoiceGroup({
  name,
  legend,
  type,
  options,
  selected,
  error,
  optional,
}: {
  name: string;
  legend: string;
  type: "checkbox" | "radio";
  options: readonly Option[];
  selected: readonly string[];
  error?: string;
  optional?: boolean;
}) {
  const errorId = error ? `${name}-error` : undefined;
  return (
    <fieldset aria-describedby={errorId} className="space-y-2">
      <legend className="mb-1.5 font-semibold">
        {legend}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 has-checked:border-brand has-checked:bg-brand-soft"
          >
            <input
              type={type}
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              className="size-4 accent-[#0e6b4f]"
            />
            {o.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
