import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

describe("proxy", () => {
  it("sends plain-http visits on our domains to https, keeping the page", async () => {
    for (const host of ["tiffinpicks.ca", "www.tiffinpicks.ca", "tiffinpicks.com"]) {
      const res = await proxy(new NextRequest(`http://${host}/signup?city=surrey`));
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(`https://${host}/signup?city=surrey`);
    }
  });

  it("leaves https and local test servers alone", async () => {
    expect((await proxy(new NextRequest("https://tiffinpicks.ca/signup"))).status).toBe(200);
    expect((await proxy(new NextRequest("http://127.0.0.1:3000/signup"))).status).toBe(200);
    expect((await proxy(new NextRequest("http://localhost:3000/"))).status).toBe(200);
  });
});
