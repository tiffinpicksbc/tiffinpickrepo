/**
 * The invitation admins send prospects from /admin/prospects/<id>/email. The subject and message are a starting
 * point the admin can edit; the footer is added on sending and can't be edited, because Canada's anti-spam law
 * (CASL) needs every such email to say who sent it, give a mailing address and a working way to opt out.
 */

export function invitationDraft(name: string, site: string): { subject: string; message: string } {
  return {
    subject: `${name} on Tiffin Picks`,
    message: `Hi ${name} team,

We're starting Tiffin Picks (${site}), a website where students and families in Metro Vancouver and the Fraser Valley compare and order tiffin from local kitchens. We came across ${name} online and would love to have you on it.

How it works for kitchens:
- You list your plans, menu, prices and the cities you deliver to.
- Customers order and pay online, and you're paid to your bank account.
- You deliver yourself, as you do today.
- We list a kitchen once we've checked its food permit.
- We take a commission on each order. You'll see the rate before you agree to anything.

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
