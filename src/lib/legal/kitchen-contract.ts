import { z } from "zod";
import { VENDOR_AGREEMENT_SECTIONS } from "@/lib/legal/vendor-agreement";
import {
  describePayouts,
  describeProtections,
  formatBps,
  type PayoutFrequency,
} from "@/lib/marketplace/terms";

// TODO(legal): a BC lawyer must review the agreement before any contract is final. Every contract built here starts
// from the DRAFT outline in vendor-agreement.ts, and pages show CONTRACT_DRAFT_NOTICE above it, signed or not.

export const CONTRACT_DRAFT_NOTICE =
  "DRAFT: this agreement has not been reviewed by a lawyer yet. It sets out how Tiffin Picks and your kitchen work together today; a reviewed version will replace it before it is final.";

export type ContractTerms = {
  commission_bps: number;
  payout_frequency: PayoutFrequency;
  payout_weekday: number;
  reserve_bps: number;
  new_kitchen_days: number;
  first_payout_delay_days: number;
  new_kitchen_daily_order_limit: number | null;
};

/** The starting text of a kitchen's contract: its business name, its own terms, then the standard agreement. */
export function contractDraft(
  kitchen: { name: string },
  terms: ContractTerms,
): { title: string; body: string } {
  const termLines = [
    `${formatBps(terms.commission_bps)} commission on each order's food (not the delivery fee).`,
    `Payouts ${describePayouts(terms.payout_frequency, terms.payout_weekday).toLowerCase()}.`,
    ...describeProtections({
      reserveBps: terms.reserve_bps,
      newKitchenDays: terms.new_kitchen_days,
      firstPayoutDelayDays: terms.first_payout_delay_days,
      dailyOrderLimit: terms.new_kitchen_daily_order_limit,
    }),
  ];
  const sections = [
    `Between Tiffin Picks (tiffinpicks.ca) and ${kitchen.name} ("your kitchen").`,
    ["Your terms", ...termLines.map((l) => `- ${l}`)].join("\n"),
    ...VENDOR_AGREEMENT_SECTIONS.map((s) => [s.title, ...s.points.map((p) => `- ${p}`)].join("\n")),
  ];
  return { title: `Kitchen agreement: ${kitchen.name}`, body: sections.join("\n\n") };
}

/** Splits a contract's text into headed sections for display: a paragraph's first line is its heading when the
 * lines after it are "- " points. */
export function contractSections(
  body: string,
): { heading: string | null; lines: string[]; points: string[] }[] {
  return body
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const points = lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim());
      const text = lines.filter((l) => !l.startsWith("- "));
      const heading = points.length > 0 && text.length === 1 ? text[0] : null;
      return { heading, lines: heading ? [] : text, points };
    });
}

export const contractSchema = z.object({
  vendorId: z.uuid(),
  id: z
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  title: z
    .string()
    .trim()
    .min(1, "Give the contract a title.")
    .max(120, "Keep the title under 120 characters."),
  body: z
    .string()
    .trim()
    .min(50, "The contract text is too short.")
    .max(40000, "Keep the contract under 40,000 characters."),
});

export const signContractSchema = z.object({
  id: z.uuid(),
  name: z
    .string()
    .trim()
    .min(2, "Type your full name to sign.")
    .max(100, "Keep your name under 100 characters."),
  agree: z.literal("on", { message: "Tick the box to show you agree." }),
});
