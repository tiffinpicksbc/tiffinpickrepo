import { expect, test } from "@playwright/test";

// Scheduled job routes (POST /api/jobs/<name>). JOBS_SECRET is deliberately not declared in cloudflare.config.ts
// (declaring an unset secret blocks deploys), so the local Worker never has it: the routes must be off.
// The signed-in paths are covered by src/app/api/jobs/[name]/route.test.ts.

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "API checks run once");
});

test("job routes refuse every call while JOBS_SECRET is unset", async ({ request }) => {
  for (const job of ["health", "permit-reminders", "unknown"]) {
    const res = await request.post(`/api/jobs/${job}`, { headers: { authorization: "Bearer anything" } });
    expect(res.status()).toBe(503);
    expect(await res.json()).toEqual({ error: "Scheduled jobs are not set up" });
  }
});
