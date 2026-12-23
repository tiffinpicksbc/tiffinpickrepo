import { describe, expect, it } from "vitest";
import { citiesIn, extractProspect, formatPhone, readableWebsite } from "./extract";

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
