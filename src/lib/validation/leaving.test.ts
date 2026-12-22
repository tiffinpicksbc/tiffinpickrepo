import { describe, expect, it } from "vitest";
import { leaveSchema } from "./leaving";

describe("leaveSchema", () => {
  it("needs a date and the confirmation", () => {
    expect(leaveSchema.safeParse({ lastDay: "2027-02-01", confirm: "on" }).success).toBe(true);
    const bad = leaveSchema.safeParse({ lastDay: "soon", reason: "x".repeat(501) });
    expect(bad.success).toBe(false);
    const fields = new Set(bad.error?.issues.map((i) => i.path[0]));
    expect(fields).toEqual(new Set(["lastDay", "reason", "confirm"]));
  });
});
