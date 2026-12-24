import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const signInWithIdToken = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    delete: ({ name }: { name: string }) => jar.delete(name),
  }),
}));
vi.mock("@/server/env", () => ({ serverEnv: { googleClient: () => ({ id: "cid", secret: "csecret" }) } }));
vi.mock("@/server/supabase/session", () => ({
  createSessionClient: async () => ({ auth: { signInWithIdToken } }),
}));
vi.mock("@/lib/log", () => ({ logError: vi.fn() }));

const { GET } = await import("./route");
const { GOOGLE_COOKIE } = await import("@/server/auth/google-cookie");

const call = (query: string) =>
  GET({ nextUrl: new URL(`https://tiffinpicks.ca/auth/google/callback?${query}`) } as never);
const saved = { state: "st", nonce: "raw-nonce", verifier: "ver", next: "/account/welcome?login=google" };

describe("Google sign-in return page", () => {
  beforeEach(() => {
    jar.set(GOOGLE_COOKIE, JSON.stringify(saved));
    signInWithIdToken.mockResolvedValue({ error: null });
  });
  afterEach(() => {
    jar.clear();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("swaps the code for Google's token, signs in to Supabase and goes on", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id_token: "idt" })));
    vi.stubGlobal("fetch", fetch);
    const res = await call("code=abc&state=st");
    expect(res.headers.get("Location")).toBe(saved.next);
    const body = fetch.mock.calls[0][1].body as URLSearchParams;
    expect(Object.fromEntries(body)).toMatchObject({
      code: "abc",
      client_id: "cid",
      client_secret: "csecret",
      code_verifier: "ver",
      redirect_uri: expect.stringMatching(/\/auth\/google\/callback$/),
    });
    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: "google", token: "idt", nonce: "raw-nonce" });
    // The cookie is used once.
    expect(jar.has(GOOGLE_COOKIE)).toBe(false);
  });

  it("refuses a wrong state or a missing cookie", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await call("code=abc&state=other")).headers.get("Location")).toBe("/account/login?error=google");
    jar.clear();
    expect((await call("code=abc&state=st")).headers.get("Location")).toBe("/account/login?error=google");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("goes back to sign-in when the customer cancels at Google or Supabase refuses", async () => {
    expect((await call("error=access_denied&state=st")).headers.get("Location")).toBe(
      "/account/login?error=google",
    );
    jar.set(GOOGLE_COOKIE, JSON.stringify(saved));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ id_token: "idt" }))));
    signInWithIdToken.mockResolvedValue({ error: { code: "bad_jwt", message: "x" } });
    expect((await call("code=abc&state=st")).headers.get("Location")).toBe("/account/login?error=google");
  });
});
