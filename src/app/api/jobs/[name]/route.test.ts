import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runJob = vi.fn();
vi.mock("@/server/jobs/run", () => ({ isJob: (name: string) => name === "health", runJob }));

const { POST } = await import("./route");

const call = (name: string, authorization?: string) =>
  POST(
    new Request(`http://localhost/api/jobs/${name}`, {
      method: "POST",
      headers: authorization ? { authorization } : {},
    }),
    { params: Promise.resolve({ name }) },
  );

describe("POST /api/jobs/<name>", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    runJob.mockReset();
  });

  it("answers 503 to everything while JOBS_SECRET is unset", async () => {
    vi.stubEnv("JOBS_SECRET", "");
    expect((await call("health", "Bearer anything")).status).toBe(503);
    expect(runJob).not.toHaveBeenCalled();
  });

  describe("with JOBS_SECRET", () => {
    beforeEach(() => vi.stubEnv("JOBS_SECRET", "test-secret"));

    it("refuses a missing or wrong token before looking at the job", async () => {
      expect((await call("health")).status).toBe(401);
      expect((await call("health", "Bearer wrong")).status).toBe(401);
      expect((await call("nope", "Bearer wrong")).status).toBe(401);
      expect(runJob).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown job", async () => {
      expect((await call("nope", "Bearer test-secret")).status).toBe(404);
    });

    it("runs the job and returns its result, never cached", async () => {
      runJob.mockResolvedValue({ status: 200, body: { job: "health", ok: true } });
      const res = await call("health", "Bearer test-secret");
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual({ job: "health", ok: true });
      expect(runJob).toHaveBeenCalledWith("health");
    });

    it("answers 500 without details when the job fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      runJob.mockRejectedValue(new Error("db down"));
      const res = await call("health", "Bearer test-secret");
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ job: "health", error: "Job failed" });
    });
  });
});
