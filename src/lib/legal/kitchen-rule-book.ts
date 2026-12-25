import { z } from "zod";

/**
 * The kitchen rule book (founder, 2026-12-25): how commission, credits, payouts and cancellations work, in plain words,
 * for an admin to share with a kitchen that asks. Never public. The text holds {placeholders} that are filled in from
 * the settings in force, so it always says what the site really does. A DRAFT until a BC lawyer reviews it.
 */

export const RULE_BOOK_DRAFT_NOTICE =
  "DRAFT: this rule book explains how Tiffin Picks works today. It has not been reviewed by a lawyer yet, and the numbers can change; we will tell you before they do.";

/** What each placeholder stands for (shown to admins next to the editor). */
export const RULE_BOOK_PLACEHOLDERS = {
  found_rate: "Commission on a customer we found, in their first months",
  found_months: "How many months that first rate lasts",
  later_rate: "Commission on a customer we found, after those months",
  own_rate: "Commission on the kitchen's own customers",
  link_days: "How long the kitchen's link is remembered",
  claim_days: "Days the kitchen has to say it already knew a customer",
  welcome_credit: "Welcome credit for customers we found",
  own_welcome_credit: "Welcome credit for the kitchen's own customers",
  thank_you_credit: "Thank-you credit amount",
  thank_you_every: "Food delivered for each thank-you credit",
  referral_credit: "Credit for inviting a friend",
  change_cutoff_hours: "Hours before a delivery when skips and changes close",
} as const;

export type RuleBookValues = Record<keyof typeof RULE_BOOK_PLACEHOLDERS, string>;

/** Fills in {placeholders}; any other text in braces stays as written. */
export function renderRuleBook(body: string, values: RuleBookValues): string {
  return body.replace(/\{([a-z_]+)\}/g, (whole, key: string) =>
    key in values ? values[key as keyof RuleBookValues] : whole,
  );
}

export const ruleBookSchema = z.object({
  body: z
    .string()
    .trim()
    .min(50, "Write at least a few lines.")
    .max(30000, "Keep it under 30,000 characters."),
});

export const DEFAULT_RULE_BOOK = `Kitchen rule book

Tiffin Picks brings customers and kitchens together. You cook, you deliver, and you look after your customers. We find customers, take payments, handle skips and pauses, and pay you every week. This page explains the money in plain words.

1. Who found the customer

Every customer is counted once for your kitchen, by whoever brought them first. That never changes later.

- Your own customers: people who join through your kitchen's own link or QR code. Share it anywhere: WhatsApp, Instagram, flyers. We remember your link for {link_days} days, so it still counts if they sign up a few days later.
- Customers we found: everyone else, for example people who found you by browsing Tiffin Picks, a student group, a search or a friend's invite.
- A customer we brought to another kitchen who later orders from you was still found by us for your kitchen.
- Already knew a customer who came another way? Within {claim_days} days of their first order you can mark "I already knew this customer". The customer confirms it with one tap, and they become your own customer from then on.

2. Commission

Commission is taken on the food only, never on your delivery fee or GST.

- Customers we found: {found_rate} for their first {found_months} months with your kitchen, then {later_rate}.
- Your own customers: {own_rate}, from the start.

The rate is fixed on each order when it is paid, so a later change never touches an order already placed.

3. Credits for customers

Credits come out of our commission, never out of your money. You earn the same either way.

- Customers we found get a {welcome_credit} welcome credit on their first plan, and a {thank_you_credit} thank-you credit for every {thank_you_every} of food delivered.
- Your own customers get a {own_welcome_credit} welcome credit.
- Anyone who invites a friend gets {referral_credit} once the friend's first plan is delivered.

4. Getting paid

- Customers pay the whole plan up front. Every Monday you are paid for that week's meals, before you cook them, less our commission.
- Money for later weeks stays on hold until their week starts.
- New kitchens: for your first weeks we may keep a small reserve and wait a few days before the first payout. Your own terms show the exact numbers.

5. Skips, pauses and cancelling

- Customers can skip or pause until {change_cutoff_hours} hours before a delivery. A skipped meal moves to the end of the plan, so you still deliver it later and are still paid for it.
- When a customer cancels, it takes effect after the week already paid to you (or the week after that too, if you pick that on your Delivery page). Only the meals after that are refunded.
- Closing for a holiday moves every meal that day to the end of the plan, and we email the customers.

6. When something goes wrong

- If a meal doesn't arrive, or you answer a problem with a refund, the refund comes off your next payout.
- A chargeback a customer's bank decides against you also comes off your payouts.
- While a problem with a meal is unanswered, payouts wait.

Questions? Email hello@tiffinpicks.ca.`;
