import { describe, expect, it } from "vitest";
import { codeChallenge, googleAuthUrl, nonceHash, randomToken, readGoogleCookie } from "./google-oauth";

describe("Google sign-in helpers", () => {
  it("makes random URL-safe tokens", () => {
    const a = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(a);
  });

  it("hashes the nonce in hex and the PKCE verifier in base64url (RFC 7636 example)", async () => {
    expect(await nonceHash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("sends Google back to our own address", () => {
    const url = new URL(
      googleAuthUrl({
        clientId: "id.apps.googleusercontent.com",
        redirectUri: "https://tiffinpicks.ca/auth/google/callback",
        state: "s",
        nonceHash: "n",
        codeChallenge: "c",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      redirect_uri: "https://tiffinpicks.ca/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      code_challenge_method: "S256",
      state: "s",
      nonce: "n",
    });
  });

  it("reads only a complete cookie", () => {
    expect(
      readGoogleCookie(JSON.stringify({ state: "s", nonce: "n", verifier: "v", next: "/account" })),
    ).toEqual({
      state: "s",
      nonce: "n",
      verifier: "v",
      next: "/account",
    });
    expect(readGoogleCookie(JSON.stringify({ state: "s" }))).toBeNull();
    expect(readGoogleCookie("not json")).toBeNull();
    expect(readGoogleCookie(undefined)).toBeNull();
  });
});
