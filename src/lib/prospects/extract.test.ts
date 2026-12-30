import { describe, expect, it } from "vitest";
import { citiesIn, contactPages, extractProspect, formatPhone, mergeFound, readableWebsite } from "./extract";

const page = `<html><head><title> Desi Kitchen | Tiffin </title><script>var x = "604-000-0000"</script></head>
<body><a href="tel:+16045550123">Call us</a> or 778.555.0199, or (416) 555-0100.
<a href="mailto:Hello@DesiKitchen.ca?subject=hi">Email</a> logo@2x.png someone@sentry.io
We deliver to Surrey, Cloverdale, New West, UBC &amp; Langley. Not to Seattle.</body></html>`;

describe("extractProspect", () => {
  const found = extractProspect(page);

  it("reads the title", () => expect(found.title).toBe("Desi Kitchen | Tiffin"));

  it("keeps BC phone numbers from links and text, formatted, and skips scripts and other provinces", () => {
    expect(found.phones).toEqual(["+1 604-555-0123", "+1 778-555-0199"]);
    expect(found.phone).toBe("+1 604-555-0123");
  });

  it("keeps real email addresses, lower case, without trackers or image names", () => {
    expect(found.emails).toEqual(["hello@desikitchen.ca"]);
  });

  it("finds the service cities a page names, including neighbourhoods and short names", () => {
    expect(found.serves).toEqual([
      "langley_city",
      "langley_township",
      "new_westminster",
      "surrey",
      "ubc_uel",
    ]);
  });
});

it("matches whole names only", () => {
  expect(citiesIn("Hopeful cooks in Missionary Ridge")).toEqual([]);
  expect(citiesIn("Delivering in Hope and Mission")).toEqual(["hope", "mission"]);
});

it("formats phone numbers one way", () => {
  expect(formatPhone("16045550123")).toBe("+1 604-555-0123");
  expect(formatPhone("(778) 555 0199")).toBe("+1 778-555-0199");
});

describe("readableWebsite", () => {
  it("accepts ordinary public websites", () => {
    expect(readableWebsite("https://www.desiswaad.ca/")?.hostname).toBe("www.desiswaad.ca");
  });
  it("refuses social networks, delivery apps, addresses, internal names and odd schemes", () => {
    for (const url of [
      "https://www.instagram.com/x/",
      "https://www.doordash.com/en/store/x",
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://localhost/",
      "https://printer.local/",
      "https://user:pw@example.ca/",
      "https://example.ca:8443/",
      "file:///etc/passwd",
      "not a url",
      null,
    ]) {
      expect(readableWebsite(url), String(url)).toBeNull();
    }
  });
});

// Founder, 2026-12-30: a business's email and phone were only on its /contact page, so the home page alone found none.
describe("contact pages", () => {
  const home = new URL("https://kitchen.example/");

  it("follows the site's own contact and about links, at most 2, never another website", () => {
    const html = `<nav><a href="/menu">Menu</a><a href="/contact">Contact</a><a href="https://kitchen.example/about-us/">About us</a>
      <a href="https://facebook.com/contact">Facebook</a><a href="/get-in-touch">Get in touch</a><a href="#top">Top</a></nav>`;
    expect(contactPages(html, home).map((u) => u.href)).toEqual([
      "https://kitchen.example/contact",
      "https://kitchen.example/about-us/",
    ]);
  });

  it("tries /contact when the home page links none", () => {
    expect(contactPages("<p>Welcome</p>", home).map((u) => u.href)).toEqual([
      "https://kitchen.example/contact",
    ]);
  });

  it("finds the email and phone a contact page shows as plain text", () => {
    const homePage = extractProspect("<title>Sample Food Services</title><p>Tiffin in Surrey</p>");
    const contact = extractProspect(`<h1>Our Contact Info</h1><p>604 555 0142</p>
      <p>Unit # 1, 100 Sample Street, Surrey, BC</p><p>samplefood@mail.example</p><p>samplefood.example</p>`);
    const all = mergeFound([homePage, contact]);
    expect(all).toMatchObject({
      title: "Sample Food Services",
      phone: formatPhone("6045550142"),
      email: "samplefood@mail.example",
      serves: ["surrey"],
    });
  });
});
