import "server-only";
import type { Json } from "@/lib/database.types";
import { site } from "@/lib/site";
import { sendEmail } from "@/server/email";
import { createServiceClient } from "@/server/supabase/service";

// Scheduled jobs, called by .github/workflows/scheduled-jobs.yml through /api/jobs/<name>. Each job records its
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

const JOBS: Record<string, (db: Db) => Promise<JobResult>> = {
  "permit-reminders": permitReminders,
  health,
};

export const isJob = (name: string) => Object.hasOwn(JOBS, name);

export async function runJob(name: string): Promise<JobResult> {
  return JOBS[name](createServiceClient());
}
