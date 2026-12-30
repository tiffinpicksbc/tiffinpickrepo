"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { checkProspectBatch } from "@/server/actions/admin-prospects";

type Totals = { checked: number; filled: number; review: number; nothing: number; failed: number };
const ZERO: Totals = { checked: 0, filled: 0, review: 0, nothing: 0, failed: 0 };

/**
 * "Check all websites": one press reads every prospect's website, a batch at a time (checkProspectBatch()), showing
 * progress as it goes. "Stop" ends it after the batch in hand.
 */
export function CheckAllProspects() {
  const [pending, start] = useTransition();
  const [totals, setTotals] = useState<Totals | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stopping = useRef(false);

  function run() {
    stopping.current = false;
    setError(null);
    setTotals(ZERO);
    setProgress(null);
    start(async () => {
      let since: string | undefined;
      let sum = ZERO;
      // a bounded loop: never more batches than the list could need, even if something goes wrong
      for (let i = 0, limit = 100; i < limit && !stopping.current; i++) {
        const r = await checkProspectBatch(since);
        if (!r.ok) {
          setError(r.message);
          return;
        }
        since = r.since;
        limit = Math.min(limit, Math.ceil(r.total / 6) + 2);
        sum = {
          checked: sum.checked + r.checked,
          filled: sum.filled + r.filled,
          review: sum.review + r.review,
          nothing: sum.nothing + r.nothing,
          failed: sum.failed + r.failed,
        };
        setTotals(sum);
        setProgress({ done: r.total - r.left, total: r.total });
        if (r.left === 0 || r.checked === 0) return;
      }
    });
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
          {error}
        </p>
      )}
      {totals && (
        <p role="status" className="rounded-xl bg-brand-soft p-4">
          {pending
            ? `Checking… ${progress ? `${progress.done} of ${progress.total} websites` : "starting"}. `
            : `Done: checked ${totals.checked} websites. `}
          {totals.filled} filled in, {totals.review} to check by hand (&ldquo;Use these&rdquo;),{" "}
          {totals.nothing} with no phone or email on their site, {totals.failed} didn&apos;t answer.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={run} disabled={pending}>
          {pending ? "Checking…" : "Check all websites"}
        </Button>
        {pending && (
          <Button type="button" variant="secondary" onClick={() => (stopping.current = true)}>
            Stop
          </Button>
        )}
      </div>
    </div>
  );
}
