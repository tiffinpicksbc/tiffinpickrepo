import { z } from "zod";
import { formatCents } from "@/lib/validation/menu";

// Tiffin Picks credit (founder, 2026-12-23): wording for the customer's credits. The rules live in the database
// (platform_settings, credit_rules()); never hard-code the amounts in copy.

export type CreditRules = {
  launch_credit_cents: number;
  credit_amount_cents: number;
  credit_every_cents: number;
  credit_min_order_cents: number;
  credit_days: number;
  referral_credit_cents: number;
  referral_monthly_limit: number;
};

export type MyCredit = {
  id: string;
  kind: string;
  amount_cents: number;
  min_order_cents: number;
  expires_at: string;
  used_on: string | null;
};

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Vancouver",
  });

const KIND_LABEL: Record<string, string> = {
  launch: "welcome credit",
  spend: "thank-you credit",
  referral: "credit for inviting a friend",
};

/** "$10 waitlist credit", and where it stands: ready (with its expiry), used on an order, or expired. */
export function creditLine(c: MyCredit, now = new Date()): { title: string; status: string; ready: boolean } {
  const title = `${formatCents(c.amount_cents)} ${KIND_LABEL[c.kind] ?? "credit"}`;
  if (c.used_on) return { title, status: `Used on order ${c.used_on}`, ready: false };
  if (new Date(c.expires_at) <= now)
    return { title, status: `Expired ${dateLabel(c.expires_at)}`, ready: false };
  const min = c.min_order_cents > 0 ? `, on a plan of ${formatCents(c.min_order_cents)} or more` : "";
  return {
    title,
    status: `Comes off your next order${min}. Use it by ${dateLabel(c.expires_at)}.`,
    ready: true,
  };
}

/**
 * Why a credit the customer holds isn't used at checkout (testing, 2026-12-24: the order summary just left it out).
 * `foodCents` is the plan's food price, which credit minimums are measured against. Null when nothing is waiting.
 */
export function unusedCreditNote(
  credits: readonly MyCredit[],
  foodCents: number,
  now = new Date(),
): string | null {
  const ready = credits
    .filter((c) => !c.used_on && new Date(c.expires_at) > now)
    .sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const c = ready[0];
  if (!c) return null;
  const what = `Your ${formatCents(c.amount_cents)} ${KIND_LABEL[c.kind] ?? "credit"}`;
  const until = `It stays in your account until ${dateLabel(c.expires_at)}.`;
  if (c.min_order_cents > foodCents) {
    return `${what} works on plans of ${formatCents(c.min_order_cents)} or more, so it isn't used on this one. ${until}`;
  }
  // The credit comes out of our commission only, so a small plan can't take a big credit.
  return `${what} is more than this plan can take, so it isn't used here. It works on a bigger plan. ${until}`;
}

/** How customers earn credit, from the rules in force; null when spend credits are switched off. */
export function earnCreditText(r: CreditRules): string | null {
  if (r.credit_every_cents === 0 || r.credit_amount_cents === 0) return null;
  return `For every ${formatCents(r.credit_every_cents)} of meals delivered to you, you get ${formatCents(r.credit_amount_cents)} off a later order. Credits last ${r.credit_days} days.`;
}

/** "Join the waitlist and get $10 off your first order", or null when there is no launch credit. */
export function launchCreditText(
  r: Pick<CreditRules, "launch_credit_cents" | "credit_min_order_cents">,
): string | null {
  if (r.launch_credit_cents === 0) return null;
  const min = r.credit_min_order_cents > 0 ? ` of ${formatCents(r.credit_min_order_cents)} or more` : "";
  return `Sign up and get ${formatCents(r.launch_credit_cents)} off your first plan${min}.`;
}

/**
 * Shown wherever an offer is (founder, 2026-12-24): we can end the offers at any time; credits already given still
 * work until they expire. Ending one = setting its amount to $0 on /admin/terms.
 */
export const CREDIT_OFFER_TERMS =
  "Tiffin Picks can change or end these offers at any time. After that no new credits are given, but credits you already have can still be used until they expire.";

/** Invite links (founder, 2026-12-24): /r/<code>, remembered in this cookie until the friend joins the waitlist. */
export const REFERRAL_COOKIE = "tp_ref";
export const isReferralCode = (code: string) => /^[A-HJ-NP-Z2-9]{8}$/i.test(code);

/** What inviting a friend is worth, from the rules in force; null when referral credits are off. */
export function referralText(r: CreditRules): string | null {
  if (r.referral_credit_cents === 0 || r.referral_monthly_limit === 0) return null;
  const friend =
    r.launch_credit_cents > 0
      ? `Your friend gets ${formatCents(r.launch_credit_cents)} off their first plan${r.credit_min_order_cents > 0 ? ` of ${formatCents(r.credit_min_order_cents)} or more` : ""}. `
      : "";
  const plan =
    r.credit_min_order_cents > 0 ? ` from a plan of ${formatCents(r.credit_min_order_cents)} or more` : "";
  return `${friend}You get ${formatCents(r.referral_credit_cents)} once their first meal${plan} is delivered, for up to ${r.referral_monthly_limit} ${r.referral_monthly_limit === 1 ? "friend" : "friends"} a month.`;
}

const dollars = (max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,5}$/, message)
    .transform((v) => Number(v) * 100)
    .refine((c) => c <= max * 100, message);

/** /admin/terms "Tiffin Picks credit": whole dollars, 0 switches a credit off. */
export const creditRulesSchema = z.object({
  launchCredit: dollars(50, "Enter $0 to $50."),
  creditAmount: dollars(50, "Enter $0 to $50."),
  creditEvery: dollars(10000, "Enter $0 to $10000."),
  creditMinOrder: dollars(1000, "Enter $0 to $1000."),
  creditDays: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Enter 7 to 365 days.")
    .transform(Number)
    .refine((n) => n >= 7 && n <= 365, "Enter 7 to 365 days."),
  referralCredit: dollars(50, "Enter $0 to $50."),
  referralLimit: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Enter 0 to 50.")
    .transform(Number)
    .refine((n) => n <= 50, "Enter 0 to 50."),
});
