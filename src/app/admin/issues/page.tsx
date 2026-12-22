import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ISSUE_STATUS_LABELS, issueKindLabel } from "@/lib/validation/issues";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Issues" };

export default function IssuesPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Issues />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

async function Issues() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("issues")
    .select("id, kind, status, created_at, refund_cents, orders(code), vendors(business_name)")
    .order("status")
    .order("created_at", { ascending: false })
    .limit(200);
  const issues = data ?? [];
  const open = issues.filter((i) => i.status === "open");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Issues</h1>
        <p className="mt-1 text-muted">
          {open.length === 0 ? "No open issues." : `${open.length} open, oldest first below.`} Customers
          report problems with a meal up to 7 days after it.
        </p>
      </div>
      {issues.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {[...open.reverse(), ...issues.filter((i) => i.status !== "open")].map((i) => (
            <li key={i.id}>
              <Link
                href={`/admin/issues/${i.id}`}
                className="flex flex-wrap justify-between gap-2 px-4 py-3 hover:bg-brand-soft"
              >
                <span>
                  <span className="font-semibold">{issueKindLabel(i.kind)}</span>
                  <span className="text-muted">
                    {" "}
                    · {i.vendors?.business_name} · {i.orders?.code}
                  </span>
                </span>
                <span className={i.status === "open" ? "font-semibold text-danger" : "text-muted"}>
                  {i.status === "open" ? "Open" : ISSUE_STATUS_LABELS[i.status]} · {when(i.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
