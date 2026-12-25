import type { Metadata } from "next";
import { Suspense } from "react";
import { KitchenSubpage } from "@/components/kitchen/subpage";
import { PrintButton } from "@/components/kitchen/print-button";
import { RuleBookText } from "@/components/legal/rule-book-text";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Rule book" };

export default function KitchenRuleBookPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <RuleBook />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { dateStyle: "long", timeZone: "America/Vancouver" });

/** The rule book copies Tiffin Picks shared with this kitchen (the latest first). */
async function RuleBook() {
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase
    .from("kitchen_rule_book_shares")
    .select("id, body, shared_at")
    .eq("vendor_id", kitchen.id)
    .order("shared_at", { ascending: false })
    .limit(1);
  const latest = data?.[0];
  return (
    <KitchenSubpage
      title="Rule book"
      intro="How commission, credits, payouts and cancellations work with Tiffin Picks."
    >
      {latest ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-sm text-muted">Shared with you on {when(latest.shared_at)}.</p>
            <PrintButton label="Print or save as PDF" />
          </div>
          <RuleBookText text={latest.body} />
        </div>
      ) : (
        <p className="text-muted">
          Want to know exactly how commission and payouts work? Email hello@tiffinpicks.ca and we&apos;ll
          share our rule book with you here.
        </p>
      )}
    </KitchenSubpage>
  );
}
