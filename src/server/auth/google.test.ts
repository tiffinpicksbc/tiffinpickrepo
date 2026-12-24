import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/env", () => ({
  serverEnv: {
    supabaseUrl: () => "https://example.supabase.co",
    supabasePublishableKey: () => "sb_publishable_x",
    googleClient: () => null,
  },
}));

const settings = (google: boolean) => new Response(JSON.stringify({ external: { google, email: true } }));

describe("googleSignInOn", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("is on only when Google is switched on in Supabase", async () => {
    const fetch = vi.fn().mockResolvedValue(settings(true));
    vi.stubGlobal("fetch", fetch);
    const { googleSignInOn } = await import("./google");
    expect(await googleSignInOn()).toBe(true);
    expect(fetch).toHaveBeenCalledWith("https://example.supabase.co/auth/v1/settings", {
      headers: { apikey: "sb_publishable_x" },
    });
    // Kept for a while: no second lookup.
    expect(await googleSignInOn()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("is off when Google is off", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(settings(false)));
    const { googleSignInOn } = await import("./google");
    expect(await googleSignInOn()).toBe(false);
  });

  it("is off when the lookup fails, so no broken button shows", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { googleSignInOn } = await import("./google");
    expect(await googleSignInOn()).toBe(false);
  });
});
