import { describe, expect, it } from "vitest";
import { contactEmail, fillsMissingContact, matchesContact, type ContactRow } from "./contact";

const row = (r: Partial<ContactRow>): ContactRow => ({
  email: null,
  phone: null,
  website: null,
  instagram: null,
  notes: null,
  latest_check: null,
  ...r,
});

describe("contactEmail", () => {
  it("uses the saved email first, then the website check, then the notes", () => {
    expect(contactEmail(row({ email: "a@x.ca", latest_check: { email: "b@x.ca" } }))).toEqual({
      email: "a@x.ca",
      from: "saved",
    });
    expect(contactEmail(row({ latest_check: { email: "b@x.ca" }, notes: "c@x.ca" }))).toEqual({
      email: "b@x.ca",
      from: "website check",
    });
    expect(contactEmail(row({ notes: "Owner said write to Orders@Tiffin-Co.ca anytime." }))).toEqual({
      email: "orders@tiffin-co.ca",
      from: "notes",
    });
    expect(contactEmail(row({ notes: "Call after 5", latest_check: { error: "timeout" } }))).toBeNull();
  });
});

describe("matchesContact", () => {
  it("filters by email, phone, website and no contact", () => {
    const withEmail = row({ latest_check: { email: "b@x.ca" } });
    const withPhone = row({ notes: "Phone 604-555-0100" });
    const withSite = row({ website: "https://x.ca" });
    const instaOnly = row({ instagram: "tiffinco" });
    const nothing = row({ notes: "Saw a flyer" });
    expect(matchesContact(withEmail, "email")).toBe(true);
    expect(matchesContact(withPhone, "email")).toBe(false);
    expect(matchesContact(withPhone, "phone")).toBe(true);
    expect(matchesContact(row({ phone: "604-555-0100" }), "phone")).toBe(true);
    expect(matchesContact(withSite, "website")).toBe(true);
    expect(matchesContact(withEmail, "website")).toBe(false);
    expect(matchesContact(nothing, "none")).toBe(true);
    expect(matchesContact(instaOnly, "none")).toBe(false);
    expect(matchesContact(withSite, "none")).toBe(false);
  });
});

describe("fillsMissingContact", () => {
  const none = { phone: null, email: null };
  it("fills a missing phone or email", () => {
    expect(fillsMissingContact(none, { email: "hello@kitchen.example" })).toBe(true);
    expect(
      fillsMissingContact(
        { phone: "604-555-0100", email: null },
        { phone: "604-555-0100", email: "a@b.example" },
      ),
    ).toBe(true);
  });
  it("never changes a saved value", () => {
    expect(
      fillsMissingContact(
        { phone: "604-555-0100", email: null },
        { phone: "778-555-0199", email: "a@b.example" },
      ),
    ).toBe(false);
    expect(fillsMissingContact({ phone: null, email: "A@b.example" }, { email: "a@b.example" })).toBe(false);
  });
  it("skips failed checks and checks that found nothing", () => {
    expect(fillsMissingContact(none, { error: "Their website didn't answer." })).toBe(false);
    expect(fillsMissingContact(none, {})).toBe(false);
  });
});
