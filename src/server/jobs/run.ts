import "server-only";
import type { Json } from "@/lib/database.types";
import { site } from "@/lib/site";
import {
  cleanSummary,
  MIN_REVIEWS_TO_SUMMARIZE,
  REVIEW_SUMMARY_PROMPT,
  reviewsForSummary,
} from "@/lib/tiffy/reviews";
import { sendEmail } from "@/server/email";
import { syncOutsideKitchens } from "@/server/outside/sync";
import { stripeReady } from "@/server/stripe/client";
import { reconcileStripe } from "@/server/stripe/reconcile";
import { createServiceClient } from "@/server/supabase/service";
import { askTiffy } from "@/server/tiffy/ask";

// Scheduled jobs, called by .github/workflows/jobs.yml through /api/jobs/<name>. Each job records its
// run in job_runs (one per Vancouver day), so a retried call does nothing twice. Results hold counts only.

type Db = ReturnType<typeof createServiceClient>;
export type JobResult = { status: number; body: Record<string, Json> };

/** Runs `work` once today: skipped when today's run already succeeded or is running now. */
async function onceToday(db: Db, job: string, work: () => Promise<Record<string, Json>>): Promise<JobResult> {
  const { data: runId, error } = await db.rpc("start_job_run", { p_job: job });
  if (error) throw new Error(`start_job_run failed: ${error.code}`);
  if (runId === null) return { status: 200, body: { job, skipped: "already ran today" } };
  try {
    const result = await work();
    await db.rpc("finish_job_run", { p_id: runId, p_ok: true, p_result: result, p_error: "" });
    return { status: 200, body: { job, ...result } };
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown error";
    await db.rpc("finish_job_run", { p_id: runId, p_ok: false, p_result: {}, p_error: message });
    throw e;
  }
}

/**
 * Sends the permit reminders due today (30, 14 and 3 days before a kitchen's checked permit expires) and marks
 * each one emailed. Without RESEND_API_KEY nothing is sent and unsent reminders are offered again on the next
 * run while the kitchen is still at that step.
 */
async function permitReminders(db: Db): Promise<JobResult> {
  return onceToday(db, "permit-reminders", async () => {
    const { data, error } = await db.rpc("queue_permit_reminders");
    if (error) throw new Error(`queue_permit_reminders failed: ${error.code}`);
    let emailed = 0;
    for (const r of data) {
      const sent = await sendEmail({
        to: r.owner_email,
        subject: `Your food permit expires in ${r.days_before} days`,
        idempotencyKey: `permit-reminder/${r.reminder_id}`,
        text: [
          `The health permit we checked for ${r.business_name} expires on ${r.permit_expires_on}.`,
          "When it expires, your kitchen stops showing on Tiffin Picks and can't take new orders. Upload your renewed permit in the kitchen portal so we can check it in time:",
          `${site.url}/kitchen`,
        ].join("\n\n"),
      });
      if (sent.sent) {
        await db
          .from("permit_reminders")
          .update({ emailed_at: new Date().toISOString() })
          .eq("id", r.reminder_id);
        emailed++;
      }
    }
    return { due: data.length, emailed };
  });
}

/**
 * Emails customers whose plan's last meal is at most 3 days away, once per order, inviting them to order again
 * (the same plan when it can still be ordered). Without RESEND_API_KEY nothing is sent or marked.
 */
async function renewalReminders(db: Db): Promise<JobResult> {
  return onceToday(db, "renewal-reminders", async () => {
    const { data, error } = await db.rpc("renewal_reminders_due");
    if (error) throw new Error(`renewal_reminders_due failed: ${error.code}`);
    let emailed = 0;
    for (const r of data) {
      const link = r.can_reorder
        ? `${site.url}/kitchens/${r.kitchen_slug}/order?plan=${r.plan_id}`
        : `${site.url}/kitchens`;
      const sent = await sendEmail({
        to: r.customer_email,
        subject: `Your ${r.kitchen_name} plan is ending`,
        idempotencyKey: `renewal-reminder/${r.order_id}`,
        text: [
          `Your last meal from ${r.kitchen_name} (${r.plan_name ?? "your plan"}) is on ${r.last_meal}.`,
          r.can_reorder
            ? `Want more? Order the same plan again: ${link}`
            : `That plan isn't available any more. Find another kitchen: ${link}`,
          "You get this email because your plan is about to end. We send it once per order.",
        ].join("\n\n"),
      });
      if (sent.sent) {
        await db
          .from("orders")
          .update({ renewal_reminded_at: new Date().toISOString() })
          .eq("id", r.order_id);
        emailed++;
      }
    }
    return { due: data.length, emailed };
  });
}

/**
 * Emails customers waiting for a full kitchen once the plan they wanted fits again (oldest first, at most 5 per
 * kitchen a day), once per waitlist place. Without RESEND_API_KEY nothing is sent or marked.
 */
async function waitlistOpenings(db: Db): Promise<JobResult> {
  return onceToday(db, "waitlist-openings", async () => {
    const { data, error } = await db.rpc("waitlist_openings");
    if (error) throw new Error(`waitlist_openings failed: ${error.code}`);
    let emailed = 0;
    for (const w of data) {
      const sent = await sendEmail({
        to: w.customer_email,
        subject: `${w.kitchen_name} has room again`,
        idempotencyKey: `kitchen-waitlist/${w.waitlist_id}`,
        text: [
          `Good news: ${w.kitchen_name} has room for ${w.plan_name} again.`,
          `Spots go first come, first served, so order soon: ${site.url}/kitchens/${w.kitchen_slug}/order?plan=${w.plan_id}`,
          "You get this email once because you joined this kitchen's waitlist. You've now left it.",
        ].join("\n\n"),
      });
      if (sent.sent) {
        await db
          .from("kitchen_waitlist")
          .update({ notified_at: new Date().toISOString() })
          .eq("id", w.waitlist_id);
        emailed++;
      }
    }
    return { due: data.length, emailed };
  });
}

/** Drafts today's payouts for kitchens whose schedule is due; admins approve them at /admin/payouts. */
async function payoutRun(db: Db): Promise<JobResult> {
  return onceToday(db, "payout-run", async () => {
    const { data, error } = await db.rpc("prepare_payouts");
    if (error) throw new Error(`prepare_payouts failed: ${error.code}`);
    return { drafted: data };
  });
}

/**
 * Compares Stripe with our books (kitchen balances, recent charges and refunds); differences become findings at
 * /admin/reconciliation. Does nothing until Stripe is set up, and is not recorded then, so it runs once it is.
 */
async function stripeReconcile(db: Db): Promise<JobResult> {
  if (!stripeReady())
    return { status: 200, body: { job: "stripe-reconcile", skipped: "Stripe is not set up" } };
  return onceToday(db, "stripe-reconcile", () => reconcileStripe(db));
}

/** The database answers, with counts only. Always answers; today's first answer is recorded. */
async function health(db: Db): Promise<JobResult> {
  const { data: counts, error } = await db.rpc("job_health_counts");
  if (error) throw new Error(`job_health_counts failed: ${error.code}`);
  const { data: runId } = await db.rpc("start_job_run", { p_job: "health" });
  if (runId !== null) {
    await db.rpc("finish_job_run", { p_id: runId, p_ok: true, p_result: counts, p_error: "" });
  }
  return { status: 200, body: { job: "health", ok: true, counts } };
}

/** Kitchens summarized a day at most, so the job stays well inside Tiffy's free daily allowance. */
const SUMMARIES_PER_DAY = 10;

/**
 * Tiffy's one-line review summary for each kitchen with at least 3 visible written reviews whose summary is missing
 * or older than its newest review (hiding a review drops the summary, `reviews_drop_summary`). Stops when Tiffy
 * can't help today; the rest wait for tomorrow.
 */
async function reviewSummaries(db: Db): Promise<JobResult> {
  return onceToday(db, "review-summaries", async () => {
    const [{ data: reviews, error }, { data: made, error: madeError }] = await Promise.all([
      db
        .from("reviews")
        .select("vendor_id, comment, created_at")
        .is("hidden_at", null)
        .not("comment", "is", null)
        .order("created_at", { ascending: false })
        .limit(5000),
      db.from("kitchen_review_summaries").select("vendor_id, review_count, latest_review_at"),
    ]);
    if (error || madeError) throw new Error(`reviews read failed: ${(error ?? madeError)!.code}`);
    const byKitchen = new Map<string, { comments: string[]; latest: string }>();
    for (const r of reviews) {
      const k = byKitchen.get(r.vendor_id) ?? { comments: [], latest: r.created_at };
      if (r.comment?.trim()) k.comments.push(r.comment);
      byKitchen.set(r.vendor_id, k);
    }
    const done = new Map(made.map((m) => [m.vendor_id, m]));
    const due = [...byKitchen].filter(([id, k]) => {
      const m = done.get(id);
      return (
        k.comments.length >= MIN_REVIEWS_TO_SUMMARIZE &&
        (!m || m.review_count !== k.comments.length || Date.parse(m.latest_review_at) < Date.parse(k.latest))
      );
    });
    let summarized = 0;
    let refused = 0;
    let stopped = "";
    for (const [vendorId, k] of due.slice(0, SUMMARIES_PER_DAY)) {
      const answer = await askTiffy({
        feature: "review_summary",
        estimate: 40,
        maxTokens: 120,
        system: REVIEW_SUMMARY_PROMPT,
        user: reviewsForSummary(k.comments),
      });
      if (!answer.ok) {
        stopped = answer.reason;
        break;
      }
      const summary = cleanSummary(answer.text);
      if (!summary) {
        refused++;
        continue;
      }
      const { error: saveError } = await db.from("kitchen_review_summaries").upsert({
        vendor_id: vendorId,
        summary,
        review_count: k.comments.length,
        latest_review_at: k.latest,
        made_at: new Date().toISOString(),
      });
      if (saveError) throw new Error(`summary save failed: ${saveError.code}`);
      summarized++;
    }
    return { due: due.length, summarized, refused, stopped };
  });
}

/** Copies Clever Puffin's list of kitchens not on Tiffin Picks yet and sends price alerts (`server/outside/sync.ts`). */
async function outsideKitchens(db: Db): Promise<JobResult> {
  return onceToday(db, "outside-kitchens", async () => {
    const { data: today, error } = await db.rpc("vancouver_today");
    if (error) throw new Error(`vancouver_today failed: ${error.code}`);
    return syncOutsideKitchens(db, today);
  });
}

const JOBS: Record<string, (db: Db) => Promise<JobResult>> = {
  "outside-kitchens": outsideKitchens,
  "review-summaries": reviewSummaries,
  "permit-reminders": permitReminders,
  "renewal-reminders": renewalReminders,
  "payout-run": payoutRun,
  "waitlist-openings": waitlistOpenings,
  "stripe-reconcile": stripeReconcile,
  health,
};

export const isJob = (name: string) => Object.hasOwn(JOBS, name);

export async function runJob(name: string): Promise<JobResult> {
  return JOBS[name](createServiceClient());
}
