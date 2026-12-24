import { describe, expect, it } from "vitest";
import { isResendTooSoon } from "./auth-errors";

describe("isResendTooSoon", () => {
  it("spots Supabase's resend interval by code or by message", () => {
    expect(isResendTooSoon({ code: "over_email_send_rate_limit" })).toBe(true);
    expect(
      isResendTooSoon({ message: "For security purposes, you can only request this after 42 seconds." }),
    ).toBe(true);
  });
  it("leaves other errors alone", () => {
    expect(isResendTooSoon({ message: "Signups not allowed for otp" })).toBe(false);
    expect(isResendTooSoon(null)).toBe(false);
  });
});
