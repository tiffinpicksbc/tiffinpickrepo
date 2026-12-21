import { describe, expect, it } from "vitest";
import { clientIp, rateLimitKey } from "./request-ip";

describe("clientIp", () => {
  it("trusts cf-connecting-ip over a client-supplied x-forwarded-for", () => {
    const h = new Headers({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4, 203.0.113.7" });
    expect(clientIp(h)).toBe("203.0.113.7");
  });

  it("falls back to the first x-forwarded-for entry locally", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" }))).toBe("10.0.0.1");
  });

  it("returns unknown without headers", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("rateLimitKey", () => {
  it("never contains the raw IP and depends on the salt", () => {
    const a = rateLimitKey("form", "203.0.113.7", "salt-a");
    expect(a).toMatch(/^form:[0-9a-f]{64}$/);
    expect(a).not.toContain("203.0.113.7");
    expect(rateLimitKey("form", "203.0.113.7", "salt-b")).not.toBe(a);
  });
});
