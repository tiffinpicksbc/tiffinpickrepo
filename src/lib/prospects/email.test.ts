import { describe, expect, it } from "vitest";
import { cleanOpening, invitationDraft, openingFacts, outreachFooter, withFooter } from "./email";

it("drafts an invitation that names the business and never promises a permit check it hasn't had", () => {
  const { subject, message } = invitationDraft("Desi Swaad", "https://tiffinpicks.ca");
  expect(subject).toBe("Desi Swaad on Tiffin Picks");
  expect(message).toContain("Hi Desi Swaad team,");
  expect(message).toContain("https://tiffinpicks.ca/vendors");
  expect(message).toContain("once we've checked its food permit");
  expect(message).not.toMatch(/inspected|verified/i);
});

it("says joining costs nothing: no sign-up or monthly fee, only a commission on orders", () => {
  const { message } = invitationDraft("Desi Swaad", "https://tiffinpicks.ca");
  expect(message).toContain("no sign-up fee and no monthly fee");
  expect(message).toContain("We only take a commission when a customer orders from you");
});

it("ends every email with who we are, a mailing address and a way to opt out", () => {
  const footer = outreachFooter(
    "PO Box 1, Surrey BC",
    "hello@tiffinpicks.ca",
    "https://tiffinpicks.ca",
    "https://tiffinpicks.ca/stop-emails?t=abc",
  );
  const email = withFooter("Hello\n\n", footer);
  expect(email).toBe(`Hello\n\n${footer}`);
  expect(footer).toContain("Tiffin Picks, PO Box 1, Surrey BC");
  expect(footer).toContain("https://tiffinpicks.ca/stop-emails?t=abc");
});

describe("Tiffy's opening paragraph", () => {
  it("keeps our own fixed words for everything we promise", () => {
    const opening =
      "We're starting Tiffin Picks, where students in Surrey and Delta find home-style meals. Your Punjabi tiffins would suit them well.";
    const { message } = invitationDraft("Rasoi Co", "https://tiffinpicks.ca", opening);
    expect(message).toContain(`Hi Rasoi Co team,\n\n${opening}\n\nHow it works for kitchens:`);
    expect(message).toContain("We list a kitchen once we've checked its food permit.");
  });

  it("refuses openings that promise, price, praise reviews, link or sign off", () => {
    expect(
      cleanOpening(
        ' "We\'re starting Tiffin Picks, where students in Surrey find home-style meals, and your tiffins would suit them." ',
      ),
    ).toBe(
      "We're starting Tiffin Picks, where students in Surrey find home-style meals, and your tiffins would suit them.",
    );
    for (const bad of [
      "We're starting Tiffin Picks and joining is free for every kitchen in Surrey this month.",
      "Your kitchen is safe and permit-checked, and students in Surrey would love it a lot.",
      "We loved your 5-star reviews and think students in Surrey would enjoy your tiffins.",
      "Visit https://tiffinpicks.ca to see how students in Surrey find home-style meals today.",
      "Too short.",
    ]) {
      expect(cleanOpening(bad)).toBeNull();
    }
  });

  it("sends only business facts", () => {
    expect(
      openingFacts({
        name: "Rasoi Co",
        kind: "tiffin",
        cuisine: "Punjabi",
        base: "Surrey",
        serves: ["Surrey", "Delta"],
      }),
    ).toBe(
      "Business: Rasoi Co\nKind: tiffin\nCuisine: Punjabi\nBased in: Surrey\nDelivers to: Surrey, Delta\nOur website: tiffinpicks.ca",
    );
  });
});
