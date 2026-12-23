import { expect, it } from "vitest";
import { invitationDraft, outreachFooter, withFooter } from "./email";

it("drafts an invitation that names the business and never promises a permit check it hasn't had", () => {
  const { subject, message } = invitationDraft("Desi Swaad", "https://tiffinpicks.ca");
  expect(subject).toBe("Desi Swaad on Tiffin Picks");
  expect(message).toContain("Hi Desi Swaad team,");
  expect(message).toContain("https://tiffinpicks.ca/vendors");
  expect(message).toContain("once we've checked its food permit");
  expect(message).not.toMatch(/inspected|verified/i);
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
