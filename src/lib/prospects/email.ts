/**
 * The invitation admins send prospects from /admin/prospects/<id>/email. The subject and message are a starting
 * point the admin can edit; the footer is added on sending and can't be edited, because Canada's anti-spam law
 * (CASL) needs every such email to say who sent it, give a mailing address and a working way to opt out.
 */

export function invitationDraft(
  name: string,
  site: string,
  /** Tiffy's opening paragraph (`personalOpening`), in place of the standard one. */
  opening?: string,
): { subject: string; message: string } {
  return {
    subject: `${name} on Tiffin Picks`,
    message: `Hi ${name} team,

${opening ?? `We're starting Tiffin Picks (${site}), a website where students and families in Metro Vancouver and the Fraser Valley compare and order tiffin from local kitchens. We came across ${name} online and would love to have you on it.`}

How it works for kitchens:
- You list your plans, menu, prices and the cities you deliver to.
- Customers order and pay online, and you're paid to your bank account.
- You deliver yourself, as you do today.
- We list a kitchen once we've checked its food permit.
- Joining Tiffin Picks costs nothing: no sign-up fee and no monthly fee. We only take a commission when a customer orders from you, and you'll see the rate before you agree to anything.

Would you like to hear more? Just reply to this email, or have a look at ${site}/vendors.

Thanks,
The Tiffin Picks team`,
  };
}

/** The part every outreach email ends with. */
export function outreachFooter(
  mailingAddress: string,
  contactEmail: string,
  site: string,
  stopLink: string,
): string {
  return `--
Tiffin Picks, ${mailingAddress}
${contactEmail}, ${site}
We wrote to the business email published on your website. To get no more emails from us, open ${stopLink} or reply "stop".`;
}

export const withFooter = (message: string, footer: string) => `${message.trim()}\n\n${footer}`;

/**
 * For "Draft a personal opening with Tiffy": Tiffy writes only the first paragraph, from the business's public
 * details (name, kind, cuisine, cities). The rest of the email, with what we promise, stays our own fixed words.
 */
export const OPENING_PROMPT = `You write the first paragraph of a friendly email from Tiffin Picks, a new website where students and families in Metro Vancouver and the Fraser Valley compare and order tiffin (home-style meal plans) from local kitchens, inviting a tiffin business to join.
Write 2 or 3 short sentences: say who we are, and why their business would suit our customers, using only the facts given.
Never invent anything about their food, reviews, customers or history. Never mention prices, commission, permits, inspections or safety. No greeting, no sign-off, no links. Return only the paragraph.`;

export function openingFacts(p: {
  name: string;
  kind: string;
  cuisine: string | null;
  base: string | null;
  serves: readonly string[];
}): string {
  return [
    `Business: ${p.name}`,
    `Kind: ${p.kind}`,
    p.cuisine && `Cuisine: ${p.cuisine}`,
    p.base && `Based in: ${p.base}`,
    p.serves.length > 0 && `Delivers to: ${p.serves.join(", ")}`,
    "Our website: tiffinpicks.ca",
  ]
    .filter(Boolean)
    .join("\n");
}

const NEVER_IN_OPENING =
  /(https?:|www\.|@|\$|\b(permit\w*|inspect\w*|safe\w*|certif\w*|commission|fee|price|free|guarantee\w*|review\w*|rated|award\w*|dear|regards|thanks|sincerely)\b)/i;

/** Tiffy's paragraph tidied, or null if it isn't one we'd send. */
export function cleanOpening(text: string): string | null {
  const s = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (s.length < 60 || s.length > 600 || NEVER_IN_OPENING.test(s)) return null;
  return s;
}
