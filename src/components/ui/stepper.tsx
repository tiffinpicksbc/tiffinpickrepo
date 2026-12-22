import Link from "next/link";
import { cn } from "@/lib/cn";

export type StepState = "done" | "current" | "upcoming";

export type StepItem = {
  label: string;
  state: StepState;
  /** Done and current steps can link back to their screen. */
  href?: string;
};

/**
 * Horizontal progress through steps (founder, 2026-12-22): a ticked circle for each done step, a filled circle for
 * the current one, grey for steps to come, joined by lines, with the label under each. Use it for anything with
 * steps. Works without JavaScript.
 */
export function Stepper({ steps, label = "Progress" }: { steps: readonly StepItem[]; label?: string }) {
  const current = steps.findIndex((s) => s.state === "current");
  return (
    <nav aria-label={label}>
      <p className="sr-only">
        {current >= 0 ? `Step ${current + 1} of ${steps.length}: ${steps[current].label}` : ""}
      </p>
      <ol className="flex items-start">
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          const body = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 flex size-8 items-center justify-center rounded-full border-2 bg-surface",
                  step.state === "done" && "border-brand bg-brand text-white",
                  step.state === "current" && "border-brand",
                  step.state === "upcoming" && "border-line",
                )}
              >
                {step.state === "done" ? (
                  <svg viewBox="0 0 16 16" className="size-4" fill="none">
                    <path
                      d="M3.5 8.5l3 3 6-7"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  <span
                    className={cn("size-3 rounded-full", step.state === "current" ? "bg-brand" : "bg-line")}
                  />
                )}
              </span>
              <span
                className={cn(
                  "mt-2 block px-1 text-center text-xs leading-tight sm:text-sm",
                  step.state === "upcoming" ? "text-muted" : "font-semibold text-ink",
                )}
              >
                {step.label}
                <span className="sr-only">
                  {step.state === "done" ? " (done)" : step.state === "current" ? " (current step)" : ""}
                </span>
              </span>
            </>
          );
          return (
            <li
              key={step.label}
              aria-current={step.state === "current" ? "step" : undefined}
              className="relative flex flex-1 flex-col items-center"
            >
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-4 left-1/2 h-0.5 w-full -translate-y-1/2",
                    step.state === "done" ? "bg-brand" : "bg-line",
                  )}
                />
              )}
              {step.href && step.state !== "upcoming" ? (
                <Link
                  href={step.href}
                  className="flex min-h-11 flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {body}
                </Link>
              ) : (
                <span className="flex flex-col items-center">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
