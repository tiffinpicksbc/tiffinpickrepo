import { describe, expect, it } from "vitest";
import { businessName, candidateUrls, hostOf, nextCities, prospectFromPage, searchQueries } from "./discover";

it("searches for tiffin services and restaurants with tiffin plans in a city", () => {
  expect(searchQueries("Surrey")).toEqual([
    "tiffin service Surrey BC",
    "Surrey BC Indian restaurant tiffin meal plan",
  ]);
});

describe("candidateUrls", () => {
  it("keeps businesses' own websites once per host, skipping directories, social media and known hosts", () => {
    const urls = candidateUrls(
      [
        { url: "https://www.yelp.com/search?x" },
        { url: "https://www.facebook.com/sometiffin/" },
        { url: "https://indianbusinesscanada.com/category/x" },
        { url: "https://surreytiffinservice.web.app/" },
        { url: "https://www.desiswaad.ca/menu" },
        { url: "https://newtiffin.ca/plans" },
        { url: "https://newtiffin.ca/about" },
        { url: "http://127.0.0.1/" },
      ],
      new Set(["desiswaad.ca"]),
    );
    expect(urls.map(String)).toEqual(["https://newtiffin.ca/plans"]);
  });

  it("matches hosts with or without www", () => {
    expect(hostOf("https://WWW.Desiswaad.ca/x")).toBe("desiswaad.ca");
  });
});

describe("prospectFromPage", () => {
  const url = new URL("https://newtiffin.ca/plans");
  const page = (body: string, head = "<title>New Tiffin | Home-style meals</title>") =>
    `<html><head>${head}</head><body>${body}</body></html>`;

  it("reads a tiffin page in BC: name, website, phone, email and the cities it names", () => {
    expect(
      prospectFromPage(
        page("Monthly tiffin plans. Free delivery in Surrey and Delta. Call 604-555-0123, hi@newtiffin.ca"),
        url,
      ),
    ).toEqual({
      name: "New Tiffin",
      kind: "tiffin_service",
      website: "https://newtiffin.ca/",
      source_url: "https://newtiffin.ca/plans",
      serves: ["delta", "surrey"],
      phone: "+1 604-555-0123",
      email: "hi@newtiffin.ca",
    });
  });

  it("marks restaurants", () => {
    const found = prospectFromPage(
      page("Tiffin service in Vancouver", "<title>Spice Restaurant - Tiffin</title>"),
      url,
    );
    expect(found?.kind).toBe("restaurant");
  });

  it("leaves out pages that aren't about tiffin, or aren't in BC", () => {
    expect(prospectFromPage(page("Butter chicken in Surrey", "<title>Spice House</title>"), url)).toBeNull();
    expect(prospectFromPage(page("Tiffin service in Brampton, call 905-555-0100"), url)).toBeNull();
  });
});

it("prefers the site name, then the first part of the title, then the host", () => {
  const url = new URL("https://x.ca/");
  expect(businessName('<meta property="og:site_name" content="Desi &amp; Co">', url)).toBe("Desi & Co");
  expect(businessName("<title>Desi Swaad — Home-Cooked Indian Tiffin</title>", url)).toBe("Desi Swaad");
  expect(businessName("", url)).toBe("x.ca");
});

it("searches cities never searched first, then those searched longest ago", () => {
  const last = new Map([
    ["surrey", "2026-12-20T00:00:00Z"],
    ["delta", "2026-12-01T00:00:00Z"],
  ]);
  expect(nextCities(["surrey", "delta", "hope", "mission"], last, 3)).toEqual(["hope", "mission", "delta"]);
});

it("gives free searches to open in the browser, and reads Instagram handles", async () => {
  const { browserSearchLinks, instagramHandle } = await import("./discover");
  expect(browserSearchLinks("Surrey")[0]).toEqual({
    query: "tiffin service Surrey BC",
    href: "https://www.google.com/search?q=tiffin%20service%20Surrey%20BC",
  });
  expect(instagramHandle("https://www.instagram.com/desi.tiffin/?hl=en")).toBe("desi.tiffin");
  expect(instagramHandle("https://www.instagram.com/reel/abc/")).toBeNull();
  expect(instagramHandle("https://desi.ca/")).toBeNull();
});
