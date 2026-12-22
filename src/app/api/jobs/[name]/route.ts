import { checkJobAuth } from "@/lib/jobs/auth";
import { serverEnv } from "@/server/env";
import { isJob, runJob } from "@/server/jobs/run";
import { logError } from "@/lib/log";

/**
 * Scheduled jobs: `POST /api/jobs/<name>` with `Authorization: Bearer <JOBS_SECRET>`.
 * Answers 503 while JOBS_SECRET is not set, 401 for a wrong token, 404 for an unknown job.
 */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const auth = await checkJobAuth(request.headers.get("authorization"), serverEnv.jobsSecret());
  if (auth === "not_configured") return json(503, { error: "Scheduled jobs are not set up" });
  if (auth === "unauthorized") return json(401, { error: "Unauthorized" });

  const { name } = await params;
  if (!isJob(name)) return json(404, { error: "Unknown job" });
  try {
    const { status, body } = await runJob(name);
    return json(status, body);
  } catch (error) {
    logError("scheduled job failed", { job: name, error });
    return json(500, { job: name, error: "Job failed" });
  }
}

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
