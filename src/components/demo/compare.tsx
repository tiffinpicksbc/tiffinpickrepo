"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { compareHref } from "@/lib/demo/kitchens";
import { liveCompareHref } from "@/lib/marketplace/listing";

// The kitchens a visitor has picked to compare, kept in this browser only (no cookies, nothing sent).
// Without JavaScript, the compare pages have their own picker, so comparing still works.
// Sample kitchens (/demo) and real kitchens (/kitchens) keep separate lists.

export const MAX_COMPARE = 3;
export type CompareScope = "demo" | "live";
const KEYS: Record<CompareScope, string> = { demo: "tp-compare", live: "tp-compare-live" };
const HREFS: Record<CompareScope, (slugs: readonly string[]) => string> = {
  demo: compareHref,
  live: liveCompareHref,
};
const EVENT = "tp-compare-change";
const EMPTY: readonly string[] = [];

const caches: Record<string, { raw: string | null; value: readonly string[] }> = {};

function read(key: string): readonly string[] {
  const raw = window.localStorage.getItem(key);
  const cached = (caches[key] ??= { raw: null, value: EMPTY });
  if (raw !== cached.raw) {
    let value: readonly string[] = EMPTY;
    try {
      const parsed: unknown = JSON.parse(raw ?? "[]");
      if (Array.isArray(parsed)) value = parsed.filter((s) => typeof s === "string").slice(0, MAX_COMPARE);
    } catch {
      value = EMPTY;
    }
    caches[key] = { raw, value };
  }
  return caches[key].value;
}

function write(key: string, slugs: readonly string[]) {
  window.localStorage.setItem(key, JSON.stringify(slugs));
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

function useCompare(scope: CompareScope) {
  return useSyncExternalStore(
    subscribe,
    () => read(KEYS[scope]),
    () => EMPTY,
  );
}

export function CompareToggle({
  slug,
  name,
  className,
  scope = "demo",
}: {
  slug: string;
  name: string;
  className?: string;
  scope?: CompareScope;
}) {
  const selected = useCompare(scope);
  const on = selected.includes(slug);
  const full = !on && selected.length >= MAX_COMPARE;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Compare ${name}`}
      title={full ? `You can compare up to ${MAX_COMPARE} kitchens` : undefined}
      disabled={full}
      onClick={() => write(KEYS[scope], on ? selected.filter((s) => s !== slug) : [...selected, slug])}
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
export function CompareTray({
  names,
  scope = "demo",
}: {
  names: Record<string, string>;
  scope?: CompareScope;
}) {
  const selected = useCompare(scope).filter((s) => s in names);
  if (selected.length === 0) return null;
  const ready = selected.length >= 2;
  return (
    <aside
      aria-label="Kitchens to compare"
      className="compare-tray fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur"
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
          onClick={() => write(KEYS[scope], [])}
          className="min-h-11 px-2 text-sm font-semibold text-muted underline-offset-4 hover:underline"
        >
          Clear
        </button>
        {ready ? (
          <Link
            href={HREFS[scope](selected)}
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
