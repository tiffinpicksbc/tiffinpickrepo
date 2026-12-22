import { describe, expect, it } from "vitest";
import { checkJobAuth } from "./auth";

describe("scheduled job auth", () => {
  it("refuses everything while no secret is set", async () => {
    expect(await checkJobAuth("Bearer anything", null)).toBe("not_configured");
    expect(await checkJobAuth(null, "")).toBe("not_configured");
  });

  it("accepts only the exact bearer token", async () => {
    expect(await checkJobAuth("Bearer s3cret-value", "s3cret-value")).toBe("ok");
    expect(await checkJobAuth("Bearer s3cret-valuf", "s3cret-value")).toBe("unauthorized");
    expect(await checkJobAuth("Bearer s3cret", "s3cret-value")).toBe("unauthorized");
    expect(await checkJobAuth("s3cret-value", "s3cret-value")).toBe("unauthorized");
    expect(await checkJobAuth("Basic s3cret-value", "s3cret-value")).toBe("unauthorized");
    expect(await checkJobAuth("Bearer ", "s3cret-value")).toBe("unauthorized");
    expect(await checkJobAuth(null, "s3cret-value")).toBe("unauthorized");
  });
});
