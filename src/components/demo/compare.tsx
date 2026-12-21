"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { compareHref } from "@/lib/demo/kitchens";

// The kitchens a visitor has picked to compare, kept in this browser only (no cookies, nothing sent).
// Without JavaScript, /demo/compare has its own picker, so comparing still works.

export const MAX_COMPARE = 3;
const KEY = "tp-compare";
const EVENT = "tp-compare-change";
const EMPTY: readonly string[] = [];

let cached: { raw: string | null; value: readonly string[] } = { raw: null, value: EMPTY };

function read(): readonly string[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cached.raw) {
    let value: readonly string[] = EMPTY;
    try {
      const parsed: unknown = JSON.parse(raw ?? "[]");
      if (Array.isArray(parsed)) value = parsed.filter((s) => typeof s === "string").slice(0, MAX_COMPARE);
    } catch {
      value = EMPTY;
    }
    cached = { raw, value };
  }
  return cached.value;
}

function write(slugs: readonly string[]) {
  window.localStorage.setItem(KEY, JSON.stringify(slugs));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function useCompare() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function CompareToggle({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const selected = useCompare();
  const on = selected.includes(slug);
  const full = !on && selected.length >= MAX_COMPARE;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Compare ${name}`}
      title={full ? `You can compare up to ${MAX_COMPARE} kitchens` : undefined}
      disabled={full}
      onClick={() => write(on ? selected.filter((s) => s !== slug) : [...selected, slug])}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        on ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:border-ink",
        className,
      )}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
        {on ? (
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
      {on ? "Added" : "Compare"}
    </button>
  );
}

/** Sticky bar along the bottom of the screen once at least one kitchen is picked. */
export function CompareTray({ names }: { names: Record<string, string> }) {
  const selected = useCompare().filter((s) => s in names);
  if (selected.length === 0) return null;
  const ready = selected.length >= 2;
  return (
    <aside
      aria-label="Kitchens to compare"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            Comparing {selected.length} of {MAX_COMPARE}
          </p>
          <p className="truncate text-sm text-muted">{selected.map((s) => names[s]).join(" · ")}</p>
        </div>
        <button
          type="button"
          onClick={() => write([])}
          className="min-h-11 px-2 text-sm font-semibold text-muted underline-offset-4 hover:underline"
        >
          Clear
        </button>
        {ready ? (
          <Link
            href={compareHref(selected)}
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold whitespace-nowrap text-white hover:bg-brand-dark"
          >
            Compare {selected.length}
          </Link>
        ) : (
          <span className="text-sm whitespace-nowrap text-muted">Pick one more</span>
        )}
      </div>
    </aside>
  );
}
