import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdjustmentForm } from "@/components/admin/issue-forms";
import { ISSUE_STATUS_LABELS, issueKindLabel } from "@/lib/validation/issues";
import { formatCents } from "@/lib/validation/menu";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Issue" };

type Params = Promise<{ id: string }>;

export default function IssuePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Issue params={params} />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

async function Issue({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: issue } = await supabase
    .from("issues")
    .select(
      `id, kind, description, photo_path, status, refund_cents, resolution_note, stripe_refund_id,
       created_at, resolved_at, vendor_id,
       orders(id, code, customer_name, total_cents, refunded_cents, stripe_payment_intent_id),
       deliveries(deliver_on, status, window_start, window_end),
       vendors(business_name)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!issue) notFound();
  const photo = issue.photo_path
    ? (await supabase.storage.from("issue-photos").createSignedUrl(issue.photo_path, 300)).data?.signedUrl
    : null;
  const order = issue.orders;
  const { count: kitchenIssues } = await supabase
    .from("issues")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", issue.vendor_id);

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <Link href="/admin/issues" className="text-sm font-semibold text-brand hover:underline">
          ← Issues
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{issueKindLabel(issue.kind)}</h1>
        <p className="mt-1 text-muted">
          Reported {when(issue.created_at)} on {order?.code} ({order?.customer_name}) from{" "}
          <Link href={`/admin/kitchens/${issue.vendor_id}`} className="underline">
            {issue.vendors?.business_name}
          </Link>
          . This kitchen has {kitchenIssues ?? 0} report{kitchenIssues === 1 ? "" : "s"} in all.
        </p>
      </div>

      <section className="space-y-3 rounded-2xl border border-line p-5">
        <p className="whitespace-pre-wrap">{issue.description}</p>
        {issue.deliveries && (
          <p className="text-sm text-muted">
            Meal for {issue.deliveries.deliver_on}, {issue.deliveries.window_start.slice(0, 5)} to{" "}
            {issue.deliveries.window_end.slice(0, 5)}. Kitchen marked it:{" "}
            {issue.deliveries.status.replaceAll("_", " ")}.
          </p>
        )}
        {photo && (
          // A signed URL from our private bucket, valid five minutes.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="Photo from the customer" className="max-h-96 rounded-xl border border-line" />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-bold">The kitchen&apos;s answer</h2>
        <p className="text-sm text-muted">
          The kitchen decides under its own policy; its payouts wait until it answers.
        </p>
        {issue.status === "open" ? (
          <p>Not answered yet.</p>
        ) : (
          <>
            <p>
              <span className="font-semibold">{ISSUE_STATUS_LABELS[issue.status]}</span>
              {issue.resolved_at && ` (${when(issue.resolved_at)})`}
              {issue.refund_cents ? `: ${formatCents(issue.refund_cents)}` : ""}.
              {issue.refund_cents && !issue.stripe_refund_id
                ? " The Stripe refund hasn't gone through yet."
                : ""}
            </p>
            {issue.resolution_note && <p className="text-muted">Note: {issue.resolution_note}</p>}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Payout adjustment</h2>
        <p className="text-sm text-muted">
          For a cost without a refund here, such as a chargeback or dispute fee the kitchen caused. It comes
          off (or is added to) the kitchen&apos;s next payout and is logged.
        </p>
        <AdjustmentForm vendorId={issue.vendor_id} orderId={order?.id} formKey={crypto.randomUUID()} />
      </section>
    </div>
  );
}
