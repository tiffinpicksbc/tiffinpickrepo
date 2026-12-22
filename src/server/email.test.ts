import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { sendEmail, textToHtml } = await import("./email");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const email = { to: "a@example.invalid", subject: "Hi", text: "Hello", idempotencyKey: "test/1" };

describe("sendEmail", () => {
  it("sends nothing and logs no address without a Resend key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await sendEmail(email)).toEqual({ sent: false, reason: "not_configured" });
    expect(fetch).not.toHaveBeenCalled();
    expect(info.mock.calls.flat().join(" ")).not.toContain("a@example.invalid");
  });

  it("sends once per idempotency key from hello@tiffinpicks.ca", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "em_1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await sendEmail(email)).toEqual({ sent: true, id: "em_1" });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers["Idempotency-Key"]).toBe("test/1");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "Tiffin Picks <hello@tiffinpicks.ca>",
      to: [email.to],
    });
  });

  it("never throws when Resend fails or cannot be reached", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 500 })));
    expect(await sendEmail(email)).toEqual({ sent: false, reason: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));
    expect(await sendEmail(email)).toEqual({ sent: false, reason: "failed" });
  });
});

describe("textToHtml", () => {
  it("escapes everything and links https URLs", () => {
    expect(textToHtml("Hi <b>you</b>\n\nSee https://tiffinpicks.ca/account")).toContain(
      '<p>Hi &lt;b&gt;you&lt;/b&gt;</p><p>See <a href="https://tiffinpicks.ca/account">https://tiffinpicks.ca/account</a></p>',
    );
  });
});
