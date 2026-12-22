import type { Metadata } from "next";
import { Suspense } from "react";
import { AnswerProblemForm } from "@/components/kitchen/answer-problem-form";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { Button } from "@/components/ui/button";
import { ISSUE_STATUS_LABELS, issueKindLabel } from "@/lib/validation/issues";
import { formatCents } from "@/lib/validation/menu";
import { retryIssueRefund } from "@/server/actions/issues";
import { stripeReady } from "@/server/stripe/client";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Problems" };

export default function KitchenProblemsPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Problems />
    </Suspense>
  );
}

const day = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

async function Problems() {
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase
    .from("issues")
    .select(
      `id, kind, description, photo_path, status, refund_cents, resolution_note, stripe_refund_id, created_at,
       orders(code, customer_name, total_cents, refunded_cents, meals), deliveries(deliver_on, status)`,
    )
    .eq("vendor_id", kitchen.id)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(200);
  const problems = data ?? [];
  const open = problems.filter((p) => p.status === "open");
  const answered = problems.filter((p) => p.status !== "open");
  const photos = new Map<string, string>();
  for (const p of open) {
    if (!p.photo_path) continue;
    const url = (await supabase.storage.from("issue-photos").createSignedUrl(p.photo_path, 300)).data
      ?.signedUrl;
    if (url) photos.set(p.id, url);
  }
  const canRefund = stripeReady();

  return (
    <KitchenSubpage
      title="Problems"
      intro="When a customer reports a problem with a meal, or you mark a meal as not delivered, you decide what to do under your own policy: refund it, refund part of it, or explain why not. The customer is emailed your answer. Your next payout waits until every problem is answered."
    >
      <Panel id="open-heading" title={open.length ? `To answer (${open.length})` : "To answer"}>
        {open.length === 0 ? (
          <p className="text-muted">Nothing to answer.</p>
        ) : (
          <ul className="divide-y divide-line">
            {open.map((p) => {
              const o = p.orders;
              const meal = o ? Math.ceil(o.total_cents / o.meals) : 0;
              const left = o ? o.total_cents - o.refunded_cents : 0;
              return (
                <li key={p.id} className="py-4">
                  <h3 className="font-semibold">
                    {issueKindLabel(p.kind)} · {o?.code} · {o?.customer_name}
                  </h3>
                  <p className="text-sm text-muted">
                    Meal for {p.deliveries ? day(p.deliveries.deliver_on) : "?"}
                    {p.deliveries?.status === "failed" ? ", marked not delivered" : ""}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap">{p.description}</p>
                  {photos.has(p.id) && (
                    // A signed URL from our private bucket, valid five minutes.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photos.get(p.id)}
                      alt="Photo from the customer"
                      className="mt-2 max-h-72 rounded-xl border border-line"
                    />
                  )}
                  <AnswerProblemForm issueId={p.id} maxRefund={formatCents(Math.min(meal, left))} />
                  {!canRefund && (
                    <p className="mt-2 text-sm text-muted">Refunds switch on once payments are live.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel id="answered-heading" title="Answered">
        {answered.length === 0 ? (
          <p className="text-muted">None yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {answered.map((p) => (
              <li key={p.id} className="py-3">
                <p className="font-semibold">
                  {issueKindLabel(p.kind)} · {p.orders?.code}
                </p>
                <p className="text-sm text-muted">
                  {p.refund_cents ? `Refunded ${formatCents(p.refund_cents)}` : ISSUE_STATUS_LABELS[p.status]}
                  {p.resolution_note ? ` · "${p.resolution_note}"` : ""}
                </p>
                {p.refund_cents && !p.stripe_refund_id ? (
                  <form action={retryIssueRefund} className="mt-2">
                    <input type="hidden" name="issueId" value={p.id} />
                    <p className="mb-2 text-sm text-danger">The refund hasn&apos;t gone through yet.</p>
                    <Button type="submit" variant="secondary">
                      Retry refund
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </KitchenSubpage>
  );
}
