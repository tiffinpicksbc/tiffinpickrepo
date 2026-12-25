"use client";

import { useState, useSyncExternalStore } from "react";
import { dollars, PRICE_STEP_CENTS } from "@/lib/marketplace/listing";

type Props = {
  /** Cheapest and dearest meal among the kitchens, in cents (whole dollars). */
  low: number;
  high: number;
  min?: number;
  max?: number;
  formId?: string;
};

/**
 * Price a meal on /kitchens: one track, two handles (founder, #14). Each handle is a native range input, so it works
 * with the keyboard, screen readers and without JavaScript; the server ignores a handle left at its end.
 */
export function PriceRange({ low, high, min, max, formId }: Props) {
  const [from, setFrom] = useState(min ?? low);
  const [to, setTo] = useState(max ?? high);
  // Once JavaScript runs, a handle left at its end isn't sent, so the address stays short; without it both are
  // sent and the server drops one at its end.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const span = Math.max(high - low, PRICE_STEP_CENTS);
  const pct = (v: number) => ((v - low) / span) * 100;
  const summary =
    from <= low && to >= high
      ? "Any price"
      : from <= low
        ? `Up to ${dollars(to)}`
        : `${dollars(from)} to ${dollars(to)}`;

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 flex w-full justify-between gap-2 px-1 text-xs font-semibold text-muted">
        <span>Price a meal</span>
        <span className="text-ink">{summary}</span>
      </legend>
      <div className="price-range relative h-11">
        <div
          className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line"
          aria-hidden="true"
        />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand"
          style={{ left: `${pct(from)}%`, right: `${100 - pct(to)}%` }}
          aria-hidden="true"
        />
        <input
          id="price-min"
          type="range"
          name={!hydrated || from > low ? "min" : undefined}
          form={formId}
          min={low}
          max={high}
          step={PRICE_STEP_CENTS}
          value={from}
          onChange={(e) => setFrom(Math.min(Number(e.target.value), to))}
          aria-label="Lowest price a meal"
          // When the handles meet near the top, the low one must sit above so it can still be moved.
          style={{ zIndex: from > low + (high - low) / 2 ? 3 : 1 }}
          aria-valuetext={dollars(from)}
        />
        <input
          id="price-max"
          type="range"
          name={!hydrated || to < high ? "max" : undefined}
          form={formId}
          min={low}
          max={high}
          step={PRICE_STEP_CENTS}
          value={to}
          onChange={(e) => setTo(Math.max(Number(e.target.value), from))}
          aria-label="Highest price a meal"
          style={{ zIndex: 2 }}
          aria-valuetext={dollars(to)}
        />
      </div>
      <div className="flex justify-between text-xs text-muted" aria-hidden="true">
        <span>{dollars(low)}</span>
        <span>{dollars(high)}</span>
      </div>
    </fieldset>
  );
}
