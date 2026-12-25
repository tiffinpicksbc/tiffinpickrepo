import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RuleBookForm } from "@/components/admin/rule-book-form";
import { PrintButton } from "@/components/kitchen/print-button";
import { RuleBookText } from "@/components/legal/rule-book-text";
import { RULE_BOOK_PLACEHOLDERS } from "@/lib/legal/kitchen-rule-book";
import { requireAdmin } from "@/server/admin/auth";
import { currentRuleBook } from "@/server/rule-book";

export const metadata: Metadata = { title: "Kitchen rule book" };

export default function RuleBookPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <RuleBook />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { dateStyle: "medium", timeZone: "America/Vancouver" });

/**
 * Founder, 2026-12-25: "some kind of rule book ... not publicly available, but should have a placeholder in admin so
 * that if somebody asks, I can share it with the kitchen".
 */
async function RuleBook() {
  const { supabase } = await requireAdmin();
  const [book, { data: shares }] = await Promise.all([
    currentRuleBook(),
    supabase
      .from("kitchen_rule_book_shares")
      .select("id, version, shared_at, vendor_id, vendors(business_name)")
      .order("shared_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Kitchen rule book</h1>
        <p className="mt-1 text-muted">
          How commission, credits, payouts and cancellations work, for kitchens that ask. It is never public.
          The numbers come from{" "}
          <Link href="/admin/terms" className="font-semibold text-brand underline">
            Terms and rules
          </Link>
          , so it always says what the site does. To give it to a kitchen, press &quot;Share the rule
          book&quot; on that kitchen&apos;s page: the owner is emailed and reads it in their portal. Or print
          it below.
        </p>
        <p className="mt-2 text-sm font-semibold">
          {book.version === 0
            ? "The standard text, not changed yet."
            : `Version ${book.version}, saved ${when(book.created_at!)}.`}
        </p>
      </div>

      <section aria-labelledby="preview-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <h2 id="preview-heading" className="text-xl font-bold">
            What a kitchen reads
          </h2>
          <PrintButton label="Print or save as PDF" />
        </div>
        <RuleBookText text={book.rendered} />
      </section>

      <section aria-labelledby="edit-heading" className="space-y-3 print:hidden">
        <h2 id="edit-heading" className="text-xl font-bold">
          Change the text
        </h2>
        <p className="text-sm text-muted">
          Write the numbers as placeholders in braces, so they follow the settings:
        </p>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {Object.entries(RULE_BOOK_PLACEHOLDERS).map(([key, label]) => (
            <li key={key}>
              <code className="font-semibold">{`{${key}}`}</code> {label} (
              {book.values[key as keyof typeof book.values]})
            </li>
          ))}
        </ul>
        <RuleBookForm body={book.body} />
      </section>

      <section aria-labelledby="shared-heading" className="space-y-3 print:hidden">
        <h2 id="shared-heading" className="text-xl font-bold">
          Shared with
        </h2>
        {(shares ?? []).length === 0 ? (
          <p className="text-muted">No kitchen yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {(shares ?? []).map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2 p-4">
                <Link href={`/admin/kitchens/${s.vendor_id}`} className="font-semibold hover:text-brand">
                  {s.vendors?.business_name ?? "Kitchen"}
                </Link>
                <span className="text-sm text-muted">
                  Version {s.version}, {when(s.shared_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
