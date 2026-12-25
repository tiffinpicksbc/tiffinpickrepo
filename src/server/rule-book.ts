import "server-only";
import { DEFAULT_RULE_BOOK, renderRuleBook, type RuleBookValues } from "@/lib/legal/kitchen-rule-book";
import type { Database } from "@/lib/database.types";
import { formatBps } from "@/lib/marketplace/terms";
import { formatCents } from "@/lib/validation/menu";
import { createServiceClient } from "@/server/supabase/service";

type Settings = Database["public"]["Tables"]["platform_settings"]["Row"];

/** The numbers the rule book's placeholders stand for, from the settings in force. */
export function ruleBookValues(s: Settings): RuleBookValues {
  return {
    found_rate: formatBps(s.default_commission_bps),
    found_months: String(s.found_intro_months),
    later_rate: formatBps(s.found_later_commission_bps),
    own_rate: formatBps(s.own_customer_commission_bps),
    link_days: String(s.kitchen_link_days),
    claim_days: String(s.own_claim_days),
    welcome_credit: formatCents(s.launch_credit_cents),
    own_welcome_credit: formatCents(s.own_welcome_credit_cents),
    thank_you_credit: formatCents(s.credit_amount_cents),
    thank_you_every: formatCents(s.credit_every_cents),
    referral_credit: formatCents(s.referral_credit_cents),
    change_cutoff_hours: String(s.change_cutoff_hours),
  };
}

/** The latest saved version (or the standard text, version 0, before anyone saved one) and the settings. */
export async function currentRuleBook() {
  const db = createServiceClient();
  const [{ data: latest }, { data: settings }] = await Promise.all([
    db
      .from("kitchen_rule_books")
      .select("version, body, created_at")
      .order("version", { ascending: false })
      .limit(1),
    db.from("platform_settings").select("*").single(),
  ]);
  if (!settings) throw new Error("platform_settings row is missing");
  const book = latest?.[0] ?? { version: 0, body: DEFAULT_RULE_BOOK, created_at: null };
  const values = ruleBookValues(settings);
  return { ...book, values, rendered: renderRuleBook(book.body, values) };
}
