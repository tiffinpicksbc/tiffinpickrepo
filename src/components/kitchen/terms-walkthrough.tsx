"use client";

import { useActionState, useRef, useState } from "react";
import { FormMessage } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { VENDOR_AGREEMENT_SECTIONS } from "@/lib/legal/vendor-agreement";
import { initialFormState } from "@/server/actions/form-state";
import { acceptVendorAgreement } from "@/server/actions/kitchen";

type Screen = { title: string; points: readonly string[] };

/**
 * The kitchen's terms, one short screen at a time (founder, 2026-12-22): its own money terms first, then each part of
 * the agreement. "I agree" moves on, Back goes back; the last "I agree" accepts the agreement for the terms shown.
 */
export function TermsWalkthrough({ money, newKitchen }: { money: string[]; newKitchen: string[] }) {
  const screens: Screen[] = [
    { title: "What you earn", points: money },
    { title: "While you're new", points: newKitchen },
    ...VENDOR_AGREEMENT_SECTIONS,
  ];
  const [index, setIndex] = useState(0);
  const [state, action, pending] = useActionState(acceptVendorAgreement, initialFormState);
  const heading = useRef<HTMLHeadingElement>(null);
  const screen = screens[index];
  const last = index === screens.length - 1;

  const go = (to: number) => {
    setIndex(to);
    // Move focus to the new screen's heading so screen readers and keyboards follow along.
    requestAnimationFrame(() => heading.current?.focus());
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="agree" value="on" />
      <div>
        <p className="text-sm text-muted">
          Part {index + 1} of {screens.length}
        </p>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-label="Terms read"
          aria-valuemin={1}
          aria-valuemax={screens.length}
          aria-valuenow={index + 1}
        >
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${((index + 1) / screens.length) * 100}%` }}
          />
        </div>
      </div>

      <section aria-live="polite">
        <h3 ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">
          {screen.title}
        </h3>
        <ul className="mt-3 space-y-3">
          {screen.points.map((p) => (
            <li key={p} className="flex gap-3">
              <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded-xl bg-turmeric-soft p-3 text-sm">
        <span className="font-semibold">Draft.</span> A lawyer is writing the full agreement. We&apos;ll ask
        you to read the final version before it applies.
      </p>

      <FormMessage state={state} />

      <div className="flex flex-wrap items-center gap-3">
        {index > 0 && (
          <Button type="button" variant="secondary" onClick={() => go(index - 1)}>
            Back
          </Button>
        )}
        {last ? (
          // Separate keys: React must not turn the "next" button into the submit button mid-click.
          <Button key="accept" type="submit" disabled={pending}>
            {pending ? "Saving…" : "I agree"}
          </Button>
        ) : (
          <Button key="next" type="button" onClick={() => go(index + 1)}>
            I agree
          </Button>
        )}
      </div>
    </form>
  );
}
