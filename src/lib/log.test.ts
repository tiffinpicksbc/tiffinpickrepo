import { afterEach, describe, expect, it, vi } from "vitest";
import { logError, redact, scrub } from "./log";

describe("error logs", () => {
  afterEach(() => vi.restoreAllMocks());

  it("are one line of JSON with the event and fields", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("live_kitchens failed", { code: "PGRST301", vendorId: "8f1c" });
    expect(spy).toHaveBeenCalledOnce();
    expect(JSON.parse(spy.mock.calls[0][0])).toEqual({
      level: "error",
      event: "live_kitchens failed",
      code: "PGRST301",
      vendorId: "8f1c",
    });
  });

  it("drop values under personal or secret keys", () => {
    expect(
      redact({
        email: "a@b.ca",
        ownerEmail: "a@b.ca",
        phone: "+16045550100",
        address: "1 Main St",
        authorization: "Bearer x",
        clientIp: "1.2.3.4",
        orderId: "TP-1A2B3C",
      }),
    ).toEqual({
      email: "[redacted]",
      ownerEmail: "[redacted]",
      phone: "[redacted]",
      address: "[redacted]",
      authorization: "[redacted]",
      clientIp: "[redacted]",
      orderId: "TP-1A2B3C",
    });
  });

  it("mask email addresses and phone numbers inside text and errors", () => {
    expect(scrub("User priya.s+t@example.ca already exists")).toBe("User [email] already exists");
    expect(scrub("call 604-555-0100 or +1 (778) 555 0199")).toBe("call [phone] or [phone]");
    expect(scrub("vendor 00000000-0000-4000-8000-00000000a001")).toBe(
      "vendor 00000000-0000-4000-8000-00000000a001",
    );
    const error = Object.assign(new Error("Duplicate key for a@b.ca"), { code: "23505" });
    expect(redact({ error })).toEqual({
      error: { name: "Error", message: "Duplicate key for [email]", code: "23505" },
    });
  });

  it("clean nested objects and arrays, and stop deep nesting", () => {
    expect(
      redact({ issue: { path: ["phone"], message: "bad 604 555 0100", contact: { email: "x@y.ca" } } }),
    ).toEqual({
      issue: { path: ["phone"], message: "bad [phone]", contact: "[redacted]" },
    });
    expect(redact({ a: { b: { c: { d: 1 } } } })).toEqual({ a: { b: { c: "[nested]" } } });
  });
});
